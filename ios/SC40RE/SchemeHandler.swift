import WebKit

// Sirve la carpeta www/ del bundle en app://sc40re/
final class SchemeHandler: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.url(forResource: "www", withExtension: nil)?.standardizedFileURL

    private let types = [
        "html": "text/html",
        "js": "text/javascript",
        "mjs": "text/javascript",
        "css": "text/css",
        "woff2": "font/woff2",
        "svg": "image/svg+xml",
        "png": "image/png",
        "webmanifest": "application/manifest+json",
        "json": "application/json",
    ]

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }
        var status = 404
        var type = "text/plain"
        var data = Data()
        if let root = root {
            // standardizedFileURL resuelve los "..": el fichero tiene que quedar dentro de www/
            let file = URL(fileURLWithPath: root.path + url.path).standardizedFileURL
            if file.path.hasPrefix(root.path + "/"), let body = try? Data(contentsOf: file) {
                status = 200
                type = types[file.pathExtension.lowercased()] ?? "application/octet-stream"
                data = body
            }
        }
        // ACAO por si WebKit trata el origen app:// como opaco al cargar módulos y fuentes
        let headers = [
            "Content-Type": type,
            "Content-Length": String(data.count),
            "Access-Control-Allow-Origin": "*",
        ]
        let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    // Respondemos en start de forma síncrona: no queda nada que cancelar
    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}
}
