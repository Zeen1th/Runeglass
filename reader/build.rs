fn main() {
    println!("cargo:rerun-if-changed=icon.ico");
    let mut resource = winresource::WindowsResource::new();
    resource
        .set_icon("icon.ico")
        .set("ProductName", "Runeglass")
        .set("FileDescription", "Runeglass text reader")
        .set("CompanyName", "Basil Alrashedi")
        .set("LegalCopyright", "Copyright (c) 2026 Basil Alrashedi")
        .set("OriginalFilename", "runeglass-reader.exe");
    resource.compile().expect("version details could not be added");
}
