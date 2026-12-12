import Foundation

/// Thin URLSession wrapper — no third-party dependencies.
/// Base URL is read from AgentStore on every call so it updates
/// immediately after provisioning without rebuilding the client.
final class ApiClient {

    static let shared = ApiClient()
    private init() {}

    private let session: URLSession = {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest  = 30
        config.timeoutIntervalForResource = 60
        return URLSession(configuration: config)
    }()

    // ── Enrollment ────────────────────────────────────────────────────────────

    func enroll(_ body: EnrollRequest) async throws -> EnrollResponse {
        try await post(path: "api/device/enroll", body: body)
    }

    // ── Heartbeat ─────────────────────────────────────────────────────────────

    func getStatus(
        code: String,
        battery: Int,
        latitude: Double?,
        longitude: Double?
    ) async throws -> DeviceStatusResponse {
        var components = URLComponents()
        components.path        = appendPath("api/device/status")
        components.queryItems  = [
            URLQueryItem(name: "code",    value: code),
            URLQueryItem(name: "battery", value: String(battery)),
        ]
        if let lat = latitude  { components.queryItems?.append(URLQueryItem(name: "lat", value: String(lat))) }
        if let lon = longitude { components.queryItems?.append(URLQueryItem(name: "lon", value: String(lon))) }

        guard let url = components.url(relativeTo: baseURL) else {
            throw AgentError.serverError("Could not build status URL")
        }
        return try await get(url: url)
    }

    // ── Command acknowledgement ───────────────────────────────────────────────

    func acknowledgeCommand(_ body: AckCommandRequest) async throws -> AckCommandResponse {
        try await post(path: "api/device/status", body: body)
    }

    // ── Location update ───────────────────────────────────────────────────────

    func updateLocation(_ body: LocationUpdateRequest) async throws -> LocationUpdateResponse {
        try await post(path: "api/device/location", body: body)
    }

    // ── Generic helpers ───────────────────────────────────────────────────────

    private func post<Req: Encodable, Res: Decodable>(
        path: String,
        body: Req
    ) async throws -> Res {
        let url = baseURL.appendingPathComponent(path)
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        do {
            request.httpBody = try JSONEncoder().encode(body)
        } catch {
            throw AgentError.decodingError(error)
        }

        return try await execute(request)
    }

    private func get<Res: Decodable>(url: URL) async throws -> Res {
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        return try await execute(request)
    }

    private func execute<Res: Decodable>(_ request: URLRequest) async throws -> Res {
        let data: Data
        let response: URLResponse

        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw AgentError.networkError(error)
        }

        if let http = response as? HTTPURLResponse,
           !(200...299).contains(http.statusCode) {
            let body = String(data: data, encoding: .utf8) ?? "<empty>"
            throw AgentError.serverError("HTTP \(http.statusCode): \(body)")
        }

        do {
            return try JSONDecoder().decode(Res.self, from: data)
        } catch {
            throw AgentError.decodingError(error)
        }
    }

    // ── Base URL ──────────────────────────────────────────────────────────────

    private var baseURL: URL {
        let raw = AgentStore.shared.serverUrl
            ?? "https://nasiyaguard.uz/mdm"
        let normalised = raw.hasSuffix("/") ? raw : raw + "/"
        return URL(string: normalised) ?? URL(string: "https://nasiyaguard.uz/mdm/")!
    }

    private func appendPath(_ path: String) -> String {
        let base = AgentStore.shared.serverUrl ?? "https://nasiyaguard.uz/mdm"
        let normalised = base.hasSuffix("/") ? base : base + "/"
        return normalised + path
    }
}
