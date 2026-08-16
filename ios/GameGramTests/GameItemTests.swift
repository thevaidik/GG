// Location: ios/GameGramTests/GameItemTests.swift
import XCTest
@testable import GameGram

final class GameItemTests: XCTestCase {

    // MARK: - GameItem Deserialization Tests

    func testDecodeSnakeCaseGameItem() throws {
        let json = """
        {
            "id": "cyber-leap",
            "title": "Cyber Leap",
            "description": "High-energy vertical arcade hopper",
            "version": "1.2.0",
            "entry_point": "/games/cyber-leap/index.html",
            "thumbnail_url": "/games/cyber-leap/thumbnail.png",
            "category": "arcade",
            "orientation": "portrait",
            "aspect_ratio": "9:16",
            "author": "GameGram Studio",
            "tags": ["arcade", "cyberpunk", "jump"],
            "is_local": true
        }
        """
        let game = try JSONDecoder().decode(GameItem.self, from: Data(json.utf8))
        XCTAssertEqual(game.id, "cyber-leap")
        XCTAssertEqual(game.title, "Cyber Leap")
        XCTAssertEqual(game.description, "High-energy vertical arcade hopper")
        XCTAssertEqual(game.version, "1.2.0")
        XCTAssertEqual(game.entryPoint, "/games/cyber-leap/index.html")
        XCTAssertEqual(game.thumbnailURL, "/games/cyber-leap/thumbnail.png")
        XCTAssertEqual(game.category, "arcade")
        XCTAssertEqual(game.orientation, "portrait")
        XCTAssertEqual(game.aspectRatio, "9:16")
        XCTAssertEqual(game.author, "GameGram Studio")
        XCTAssertEqual(game.tags, ["arcade", "cyberpunk", "jump"])
        XCTAssertTrue(game.isLocal)
    }

    func testDecodeCamelCaseGameItem() throws {
        let json = """
        {
            "id": "tap-speed",
            "title": "Tap Speed",
            "description": "Fast reflexes",
            "version": "1.0.0",
            "entryPoint": "https://cdn.gamegram.com/tap-speed/index.html",
            "thumbnailUrl": "https://cdn.gamegram.com/tap-speed/thumb.png",
            "category": "action",
            "orientation": "portrait",
            "aspectRatio": "9:16",
            "creator": "Speedy Dev",
            "tags": ["reflexes"],
            "isLocal": false
        }
        """
        let game = try JSONDecoder().decode(GameItem.self, from: Data(json.utf8))
        XCTAssertEqual(game.id, "tap-speed")
        XCTAssertEqual(game.title, "Tap Speed")
        XCTAssertEqual(game.entryPoint, "https://cdn.gamegram.com/tap-speed/index.html")
        XCTAssertEqual(game.thumbnailURL, "https://cdn.gamegram.com/tap-speed/thumb.png")
        XCTAssertEqual(game.author, "Speedy Dev")
        XCTAssertFalse(game.isLocal)
    }

    func testDecodeCamelCaseGameItemWithIsLocalTrue() throws {
        let json = """
        {
            "id": "local-game",
            "title": "Local Game",
            "entryPoint": "/games/local-game/index.html",
            "isLocal": true
        }
        """
        let game = try JSONDecoder().decode(GameItem.self, from: Data(json.utf8))
        XCTAssertEqual(game.id, "local-game")
        XCTAssertTrue(game.isLocal)
    }

    func testDecodeGameItemWithSnakeCaseIsLocal() throws {
        let json = """
        {
            "id": "snake-local-game",
            "title": "Snake Local Game",
            "is_local": true
        }
        """
        let game = try JSONDecoder().decode(GameItem.self, from: Data(json.utf8))
        XCTAssertEqual(game.id, "snake-local-game")
        XCTAssertTrue(game.isLocal)
    }

    func testDecodeGameItemWithNullIsLocalDefaultsFalse() throws {
        let json = """
        {
            "id": "null-local-game",
            "title": "Null Local Game",
            "is_local": null,
            "isLocal": null
        }
        """
        let game = try JSONDecoder().decode(GameItem.self, from: Data(json.utf8))
        XCTAssertEqual(game.id, "null-local-game")
        XCTAssertFalse(game.isLocal)
    }

    func testGameItemRoundtripEncoding() throws {
        let original = GameItem.sampleCyberLeap
        let encoded = try JSONEncoder().encode(original)
        let decoded = try JSONDecoder().decode(GameItem.self, from: encoded)

        XCTAssertEqual(original.id, decoded.id)
        XCTAssertEqual(original.title, decoded.title)
        XCTAssertEqual(original.entryPoint, decoded.entryPoint)
        XCTAssertEqual(original.isLocal, decoded.isLocal)
    }

    func testGameItemHashableAndIdentifiable() {
        let game1 = GameItem.sampleCyberLeap
        let game2 = GameItem(
            id: "cyber-leap",
            title: "Cyber Leap",
            entryPoint: "/games/cyber-leap/index.html"
        )
        let set: Set<GameItem> = [game1, game2]
        XCTAssertEqual(set.count, 1)
        XCTAssertEqual(game1.id, "cyber-leap")
    }

    func testResolvedURL() {
        let remoteGame = GameItem(
            id: "remote-game",
            title: "Remote Game",
            entryPoint: "https://games.gamegram.com/demo/index.html",
            isLocal: false
        )
        let remoteURL = remoteGame.resolvedURL()
        XCTAssertEqual(remoteURL?.absoluteString, "https://games.gamegram.com/demo/index.html")

        let relativeGame = GameItem(
            id: "relative-game",
            title: "Relative Game",
            entryPoint: "games/relative-game/index.html",
            isLocal: false
        )
        let baseURL = URL(string: "https://api.gamegram.com")!
        let resolved = relativeGame.resolvedURL(baseURL: baseURL)
        XCTAssertEqual(resolved?.absoluteString, "https://api.gamegram.com/games/relative-game/index.html")
    }

    func testSampleGamesCatalog() {
        XCTAssertFalse(GameItem.sampleGames.isEmpty)
        XCTAssertTrue(GameItem.sampleGames.contains(where: { $0.id == "cyber-leap" }))
        XCTAssertTrue(GameItem.sampleGames.contains(where: { $0.id == "tap-speed" }))
        XCTAssertTrue(GameItem.sampleGames.contains(where: { $0.id == "memory-match" }))
    }

    // MARK: - Score Models Tests

    func testScoreSubmissionRequestEncoding() throws {
        let request = ScoreSubmissionRequest(
            gameId: "cyber-leap",
            playerId: "usr_123",
            playerName: "NeonRider",
            score: 450,
            metadata: ["difficulty": "hard"],
            sessionId: "sess_abc"
        )
        let data = try JSONEncoder().encode(request)
        let decoded = try JSONDecoder().decode(ScoreSubmissionRequest.self, from: data)

        XCTAssertEqual(decoded.gameId, "cyber-leap")
        XCTAssertEqual(decoded.playerId, "usr_123")
        XCTAssertEqual(decoded.playerName, "NeonRider")
        XCTAssertEqual(decoded.score, 450)
        XCTAssertEqual(decoded.metadata?["difficulty"], "hard")
        XCTAssertEqual(decoded.sessionId, "sess_abc")
    }

    func testScoreSubmissionResponseDecoding() throws {
        let json = """
        {
            "status": "success",
            "score_id": "sc_999",
            "game_id": "cyber-leap",
            "player_id": "usr_123",
            "player_name": "NeonRider",
            "score": 450,
            "rank": 3,
            "is_high_score": true,
            "submitted_at": "2026-08-16T12:00:00Z"
        }
        """
        let response = try JSONDecoder().decode(ScoreSubmissionResponse.self, from: Data(json.utf8))
        XCTAssertEqual(response.status, "success")
        XCTAssertEqual(response.scoreId, "sc_999")
        XCTAssertEqual(response.gameId, "cyber-leap")
        XCTAssertEqual(response.score, 450)
        XCTAssertEqual(response.rank, 3)
        XCTAssertTrue(response.isHighScore)
        XCTAssertEqual(response.submittedAt, "2026-08-16T12:00:00Z")
    }

    func testLeaderboardResponseDecoding() throws {
        let json = """
        {
            "game_id": "cyber-leap",
            "total_entries": 2,
            "leaderboard": [
                {
                    "rank": 1,
                    "score_id": "sc_1",
                    "player_id": "usr_1",
                    "player_name": "Alpha",
                    "score": 1000,
                    "submitted_at": "2026-08-16T10:00:00Z"
                },
                {
                    "rank": 2,
                    "score_id": "sc_2",
                    "player_id": "usr_2",
                    "player_name": "Beta",
                    "score": 850,
                    "submitted_at": "2026-08-16T11:00:00Z"
                }
            ]
        }
        """
        let leaderboard = try JSONDecoder().decode(LeaderboardResponse.self, from: Data(json.utf8))
        XCTAssertEqual(leaderboard.gameId, "cyber-leap")
        XCTAssertEqual(leaderboard.totalEntries, 2)
        XCTAssertEqual(leaderboard.leaderboard.count, 2)
        XCTAssertEqual(leaderboard.leaderboard[0].rank, 1)
        XCTAssertEqual(leaderboard.leaderboard[0].score, 1000)
        XCTAssertEqual(leaderboard.leaderboard[1].rank, 2)
        XCTAssertEqual(leaderboard.leaderboard[1].score, 850)
    }

    func testLeaderboardResponseDefaultTotalEntries() throws {
        let json = """
        {
            "game_id": "cyber-leap",
            "leaderboard": [
                {
                    "rank": 1,
                    "score_id": "sc_1",
                    "player_id": "usr_1",
                    "player_name": "Alpha",
                    "score": 1000
                }
            ]
        }
        """
        let leaderboard = try JSONDecoder().decode(LeaderboardResponse.self, from: Data(json.utf8))
        XCTAssertEqual(leaderboard.gameId, "cyber-leap")
        XCTAssertEqual(leaderboard.totalEntries, 1)
        XCTAssertEqual(leaderboard.leaderboard.count, 1)
    }

    func testLeaderboardResponseExplicitTotalEntriesCamelCase() throws {
        let json = """
        {
            "gameId": "cyber-leap",
            "leaderboard": [],
            "totalEntries": 42
        }
        """
        let leaderboard = try JSONDecoder().decode(LeaderboardResponse.self, from: Data(json.utf8))
        XCTAssertEqual(leaderboard.gameId, "cyber-leap")
        XCTAssertEqual(leaderboard.totalEntries, 42)
        XCTAssertEqual(leaderboard.leaderboard.count, 0)
    }

    func testGameOverDataInitialization() {
        let gameOver = GameOverData(
            gameId: "cyber-leap",
            score: 300,
            highScore: 500,
            isNewHighScore: false,
            rank: 5,
            durationSeconds: 30
        )
        XCTAssertEqual(gameOver.gameId, "cyber-leap")
        XCTAssertEqual(gameOver.score, 300)
        XCTAssertEqual(gameOver.highScore, 500)
        XCTAssertFalse(gameOver.isNewHighScore)
        XCTAssertEqual(gameOver.rank, 5)
        XCTAssertEqual(gameOver.durationSeconds, 30)
    }
}
