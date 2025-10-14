// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            execute_ffmpeg,
            open_file,
            probe_media,
            temp_preview_path,
            copy_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

use tauri::Emitter;

use std::process::{Command, Stdio};
use std::io::{BufRead, BufReader};
use tauri::Window;
use tauri_plugin_dialog;

#[tauri::command]
async fn execute_ffmpeg(
    args: Vec<String>,
    window: Window
) -> Result<String, String> {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(&args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd.spawn()
        .map_err(|e| format!("Failed to spawn FFmpeg: {}", e))?;

    let _stdout = child.stdout.take().unwrap();
    let stderr = child.stderr.take().unwrap();

    // Handle stderr for progress parsing
    let stderr_window = window.clone();
    let stderr_handle = std::thread::spawn(move || {
        let reader = BufReader::new(stderr);
        for line_result in reader.lines() {
            match line_result {
                Ok(line) => {
                    // Forward raw stderr lines for debugging
                    let _ = stderr_window.emit("ffmpeg-stderr", &line);
                    if let Some(progress) = parse_progress(&line) {
                        // Use a more robust event emission approach
                        let _ = stderr_window.emit("ffmpeg-progress", progress);
                    }
                }
                Err(e) => {
                    eprintln!("Error reading stderr line: {}", e);
                }
            }
        }
    });

    let status = child.wait()
        .map_err(|e| format!("FFmpeg process failed: {}", e))?;

    let _ = stderr_handle.join();

    if status.success() {
        Ok("FFmpeg execution completed successfully".to_string())
    } else {
        Err(format!("FFmpeg failed with exit code: {:?}", status.code()))
    }
}

// ProgressData is now just a JSON value for flexibility

fn parse_progress(line: &str) -> Option<serde_json::Value> {
    // Parse FFmpeg progress lines like:
    // frame=  123 fps= 30 q=28.0 size=  5120kB time=00:00:41.13 bitrate=1019.2kbits/s speed=1.0x

    let mut progress_data = serde_json::Map::new();

    // Extract frame number
    if let Some(frame_match) = regex::Regex::new(r"frame=\s*(\d+)")
        .unwrap()
        .captures(line)
    {
        if let Ok(frame) = frame_match[1].parse::<u32>() {
            progress_data.insert("frame".to_string(), serde_json::Value::Number(frame.into()));
        }
    }

    // Extract FPS
    if let Some(fps_match) = regex::Regex::new(r"fps=\s*([\d.]+)")
        .unwrap()
        .captures(line)
    {
        if let Ok(fps) = fps_match[1].parse::<f32>() {
            progress_data.insert("fps".to_string(), serde_json::Value::Number(serde_json::Number::from_f64(fps as f64).unwrap()));
        }
    }

    // Extract time
    if let Some(time_match) = regex::Regex::new(r"time=(\d{2}):(\d{2}):([\d.]+)")
        .unwrap()
        .captures(line)
    {
        progress_data.insert("time".to_string(), serde_json::Value::String(time_match[0].to_string()));
    }

    // Extract bitrate
    if let Some(bitrate_match) = regex::Regex::new(r"bitrate=([\d.]+)")
        .unwrap()
        .captures(line)
    {
        progress_data.insert("bitrate".to_string(), serde_json::Value::String(bitrate_match[1].to_string()));
    }

    // Extract size
    if let Some(size_match) = regex::Regex::new(r"size=\s*(\d+)kB")
        .unwrap()
        .captures(line)
    {
        if let Ok(size) = size_match[1].parse::<u32>() {
            progress_data.insert("size_kb".to_string(), serde_json::Value::Number(size.into()));
        }
    }

    // Extract speed
    if let Some(speed_match) = regex::Regex::new(r"speed=([\d.]+)x")
        .unwrap()
        .captures(line)
    {
        if let Ok(speed) = speed_match[1].parse::<f32>() {
            progress_data.insert("speed".to_string(), serde_json::Value::Number(serde_json::Number::from_f64(speed as f64).unwrap()));
        }
    }

    // Only return progress if we have some data
    if !progress_data.is_empty() {
        Some(serde_json::Value::Object(progress_data))
    } else {
        None
    }
}

#[tauri::command]
async fn open_file(path: String) -> Result<String, String> {
    use std::process::Command;

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open file: {}", e))?;
    }

    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .arg("/C")
            .arg("start")
            .arg("")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open file: {}", e))?;
    }

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open file: {}", e))?;
    }

    Ok("File opened successfully".to_string())
}

use regex;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

#[tauri::command]
async fn probe_media(path: String) -> Result<serde_json::Value, String> {
    // Try ffprobe first
    let ffprobe_output = Command::new("ffprobe")
        .args([
            "-v",
            "quiet",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            &path,
        ])
        .stdout(Stdio::piped())
        .output();

    let mut meta: serde_json::Value = serde_json::json!({ "path": path });

    if let Ok(out) = ffprobe_output {
        if out.status.success() {
            if let Ok(text) = String::from_utf8(out.stdout) {
                if let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) {
                    meta = json;
                }
            }
        }
    }

    // Generate a small thumbnail via ffmpeg (best effort)
    let tmp_dir = std::env::temp_dir();
    let millis = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis();
    let file_name = format!("ffw_thumb_{}.jpg", millis);
    let thumb_path = tmp_dir.join(file_name);

    let _ = Command::new("ffmpeg")
        .args([
            "-y",
            "-ss",
            "1",
            "-i",
            &path,
            "-frames:v",
            "1",
            "-vf",
            "scale=320:-1",
            thumb_path.to_str().unwrap_or("")
        ])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();

    let thumb_str = format!("file://{}", thumb_path.display());

    // Merge metadata + thumbnail path
    let mut out_obj = serde_json::Map::new();
    out_obj.insert("thumbnail".into(), serde_json::Value::String(thumb_str));
    out_obj.insert("raw".into(), meta);
    Ok(serde_json::Value::Object(out_obj))
}

#[tauri::command]
async fn temp_preview_path(filename: String) -> Result<String, String> {
    let mut p: PathBuf = std::env::temp_dir();
    p.push(filename);
    Ok(format!("{}", p.display()))
}

#[tauri::command]
async fn copy_file(src: String, dest: String) -> Result<(), String> {
    fs::copy(src, dest).map_err(|e| format!("copy failed: {}", e))?;
    Ok(())
}
