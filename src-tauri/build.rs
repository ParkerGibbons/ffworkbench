fn main() {
    // Build without custom icons for now to avoid API compatibility issues
    tauri_build::try_build(tauri_build::Attributes::default()).unwrap();

    println!("cargo:rerun-if-changed=icons/");
}
