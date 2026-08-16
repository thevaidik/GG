// Location: ios/GameGramTests/APIClientTests.swift
import XCTest
@testable import GameGram

// MARK: - Mock URL Protocol for Network Isolation

final class MockURLProtocol: URLProtocol {
    static var requestHandler: ((URLRequest) throws -> (HTTPURLResponse, Data))?

    override class func canInit(with request: URLRequest) -> Bool {
        return true
    }

    override class func canonicalRequest(for request: URLRequest) -> URLRequest {
        return request
    }

    override func startLoading() {
        guard let handler = MockURLProtocol.requestHandler else {
            XCTFail("MockURLProtocol.requestHandler was not set")
            return
        }

        do {
            let (response, data) = try handler(request)
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: data)
            client?.urlProtocolDidFinishLoading(self)
        } catch {
            client?.urlProtocol(self, didFailWithError: error)
        }
    }

    override func stopLoading() {}
}

final class APIClientTests: XCTestCase {

    private var apiClient: GameGramAPIClient!
    private let testBaseURL = URL(string: "http://127.0.0.1:8080")!

    override func setUp() {
        super.setUp()
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [MockURLProtocol.self]
        let session = URLSession(configuration: configuration)
        apiClient = GameGramAPIClient(baseURL: testBaseURL, session: session)
    }

    override func tearDown() {
        MockURLProtocol.requestHandler = nil
        apiClient = nil
        super.tearDown()
    }

    // MARK: - Health Check Tests

    func testCheckHealthSuccess() async {
        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.path, "/health")
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, Data("{\"status\":\"healthy\"}".utf8))
        }

        let isHealthy = await apiClient.checkHealth()
        XCTAssertTrue(isHealthy)
    }

    func testCheckHealthFailure() async {
        MockURLProtocol.requestHandler = { request in
            let response = HTTPURLResponse(url: request.url!, statusCode: 500, httpVersion: nil, headerFields: nil)!
            return (response, Data("{\"status\":\"error\"}".utf8))
        }

        let isHealthy = await apiClient.checkHealth()
        XCTAssertFalse(isHealthy)
    }

    // MARK: - Fetch Games Tests

    func testFetchGamesListSuccess() async throws {
        let jsonResponse = """
        [
            {
                "id": "cyber-leap",
                "title": "Cyber Leap",
                "entry_point": "/games/cyber-leap/index.html",
                "category": "arcade"
            },
            {
                "id": "tap-speed",
                "title": "Tap Speed",
                "entry_point": "/games/tap-speed/index.html",
                "category": "arcade"
            }
        ]
        """

        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.path, "/api/games")
            XCTAssertEqual(request.httpMethod, "GET")
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, Data(jsonResponse.utf8))
        }

        let games = try await apiClient.fetchGames()
        XCTAssertEqual(games.count, 2)
        XCTAssertEqual(games[0].id, "cyber-leap")
        XCTAssertEqual(games[1].id, "tap-speed")
    }

    func testFetchGamesWrappedObjectSuccess() async throws {
        let jsonResponse = """
        {
            "total": 1,
            "games": [
                {
                    "id": "neon-puzzle",
                    "title": "Neon Puzzle",
                    "entry_point": "/games/neon-puzzle/index.html",
                    "category": "puzzle"
                }
            ]
        }
        """

        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.path, "/api/games")
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, Data(jsonResponse.utf8))
        }

        let games = try await apiClient.fetchGames()
        XCTAssertEqual(games.count, 1)
        XCTAssertEqual(games[0].id, "neon-puzzle")
    }

    func testFetchGamesNetworkErrorThrows() async {
        MockURLProtocol.requestHandler = { request in
            throw URLError(.notConnectedToInternet)
        }

        do {
            _ = try await apiClient.fetchGames()
            XCTFail("Expected fetchGames to throw on network error")
        } catch {
            XCTAssertTrue(error is APIError)
        }
    }

    func testFetchGamesHTTPErrorThrows() async {
        MockURLProtocol.requestHandler = { request in
            let response = HTTPURLResponse(url: request.url!, statusCode: 500, httpVersion: nil, headerFields: nil)!
            return (response, Data("{\"error\":\"Internal Server Error\"}".utf8))
        }

        do {
            _ = try await apiClient.fetchGames()
            XCTFail("Expected fetchGames to throw on 500 error")
        } catch let apiError as APIError {
            if case .httpError(let code, _) = apiError {
                XCTAssertEqual(code, 500)
            } else {
                XCTFail("Expected APIError.httpError")
            }
        } catch {
            XCTFail("Expected APIError")
        }
    }

    // MARK: - Submit Score Tests

    func testSubmitScoreSuccess() async throws {
        let jsonResponse = """
        {
            "status": "success",
            "score_id": "sc_server_123",
            "game_id": "cyber-leap",
            "player_id": "usr_player",
            "player_name": "Test Runner",
            "score": 500,
            "rank": 2,
            "is_high_score": true,
            "submitted_at": "2026-08-16T12:00:00Z"
        }
        """

        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.path, "/api/scores")
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), "application/json")
            let response = HTTPURLResponse(url: request.url!, statusCode: 201, httpVersion: nil, headerFields: nil)!
            return (response, Data(jsonResponse.utf8))
        }

        let submission = ScoreSubmissionRequest(
            gameId: "cyber-leap",
            playerId: "usr_player",
            playerName: "Test Runner",
            score: 500
        )
        let result = try await apiClient.submitScore(submission)
        XCTAssertEqual(result.status, "success")
        XCTAssertEqual(result.scoreId, "sc_server_123")
        XCTAssertEqual(result.rank, 2)
        XCTAssertTrue(result.isHighScore)
    }

    func testSubmitScoreOfflineFallbackRecording() async throws {
        MockURLProtocol.requestHandler = { request in
            throw URLError(.timedOut)
        }

        let submission = ScoreSubmissionRequest(
            gameId: "cyber-leap",
            playerId: "usr_local",
            playerName: "Local Runner",
            score: 300
        )
        let result = try await apiClient.submitScore(submission)
        XCTAssertEqual(result.status, "success")
        XCTAssertTrue(result.scoreId?.hasPrefix("local_") == true)
        XCTAssertEqual(result.score, 300)
        XCTAssertEqual(result.rank, 1)
        XCTAssertTrue(result.isHighScore)
    }

    // MARK: - Fetch Leaderboard Tests

    func testFetchLeaderboardSuccess() async throws {
        let jsonResponse = """
        {
            "game_id": "cyber-leap",
            "total_entries": 1,
            "leaderboard": [
                {
                    "rank": 1,
                    "score_id": "sc_top",
                    "player_id": "usr_pro",
                    "player_name": "ProPlayer",
                    "score": 9999
                }
            ]
        }
        """

        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.path, "/api/leaderboard")
            XCTAssertTrue(request.url?.query?.contains("game_id=cyber-leap") == true)
            XCTAssertTrue(request.url?.query?.contains("limit=5") == true)
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, Data(jsonResponse.utf8))
        }

        let leaderboard = try await apiClient.fetchLeaderboard(gameId: "cyber-leap", limit: 5)
        XCTAssertEqual(leaderboard.gameId, "cyber-leap")
        XCTAssertEqual(leaderboard.leaderboard.count, 1)
        XCTAssertEqual(leaderboard.leaderboard[0].score, 9999)
    }
}
