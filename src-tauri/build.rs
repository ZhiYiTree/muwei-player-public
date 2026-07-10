fn main() {
    if std::env::var("PROFILE").as_deref() == Ok("debug") {
        let installer = std::path::Path::new("lumi-installer.exe");
        if !installer.exists() {
            std::fs::write(installer, b"debug placeholder; release build generates the real installer").unwrap();
        }
    }
    tauri_build::build()
}
