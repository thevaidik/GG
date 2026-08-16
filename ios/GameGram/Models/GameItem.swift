// Location: ios/GameGram/Models/GameItem.swift
import Foundation

public struct GameItem: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let title: String
    public let description: String
    public let version: String
    public let entryPoint: String
    public let thumbnailURL: String?
    public let category: String
    public let orientation: String
    public let aspectRatio: String
    public let author: String
    public let tags: [String]
    public let isLocal: Bool

    enum CodingKeys: String, CodingKey {
        case id
        case title
        case description
        case version
        case entryPoint = "entry_point"
        case url
        case altEntryPoint = "entryPoint"
        case thumbnailURL = "thumbnail_url"
        case thumbnail
        case altThumbnailURL = "thumbnailUrl"
        case category
        case orientation
        case aspectRatio = "aspect_ratio"
        case altAspectRatio = "aspectRatio"
        case author
        case creator
        case tags
        case isLocal = "is_local"
        case altIsLocal = "isLocal"
    }

    public init(
        id: String,
        title: String,
        description: String = "",
        version: String = "1.0.0",
        entryPoint: String,
        thumbnailURL: String? = nil,
        category: String = "arcade",
        orientation: String = "portrait",
        aspectRatio: String = "9:16",
        author: String = "GameGram Studio",
        tags: [String] = [],
        isLocal: Bool = false
    ) {
        self.id = id
        self.title = title
        self.description = description
        self.version = version
        self.entryPoint = entryPoint
        self.thumbnailURL = thumbnailURL
        self.category = category
        self.orientation = orientation
        self.aspectRatio = aspectRatio
        self.author = author
        self.tags = tags
        self.isLocal = isLocal
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.id = try container.decode(String.self, forKey: .id)
        self.title = try container.decode(String.self, forKey: .title)
        self.description = try container.decodeIfPresent(String.self, forKey: .description) ?? ""
        self.version = try container.decodeIfPresent(String.self, forKey: .version) ?? "1.0.0"

        if let ep = try container.decodeIfPresent(String.self, forKey: .entryPoint) {
            self.entryPoint = ep
        } else if let u = try container.decodeIfPresent(String.self, forKey: .url) {
            self.entryPoint = u
        } else if let altEp = try container.decodeIfPresent(String.self, forKey: .altEntryPoint) {
            self.entryPoint = altEp
        } else {
            self.entryPoint = "/games/\(id)/index.html"
        }

        if let t = try container.decodeIfPresent(String.self, forKey: .thumbnailURL) {
            self.thumbnailURL = t
        } else if let altT = try container.decodeIfPresent(String.self, forKey: .thumbnail) {
            self.thumbnailURL = altT
        } else {
            self.thumbnailURL = try container.decodeIfPresent(String.self, forKey: .altThumbnailURL)
        }

        self.category = try container.decodeIfPresent(String.self, forKey: .category) ?? "arcade"
        self.orientation = try container.decodeIfPresent(String.self, forKey: .orientation) ?? "portrait"

        if let ar = try container.decodeIfPresent(String.self, forKey: .aspectRatio) {
            self.aspectRatio = ar
        } else {
            self.aspectRatio = try container.decodeIfPresent(String.self, forKey: .altAspectRatio) ?? "9:16"
        }

        if let a = try container.decodeIfPresent(String.self, forKey: .author) {
            self.author = a
        } else {
            self.author = try container.decodeIfPresent(String.self, forKey: .creator) ?? "GameGram Studio"
        }

        self.tags = try container.decodeIfPresent([String].self, forKey: .tags) ?? []
        self.isLocal = (try? container.decodeIfPresent(Bool.self, forKey: .isLocal)) ?? (try? container.decodeIfPresent(Bool.self, forKey: .altIsLocal)) ?? false
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(title, forKey: .title)
        try container.encode(description, forKey: .description)
        try container.encode(version, forKey: .version)
        try container.encode(entryPoint, forKey: .entryPoint)
        try container.encodeIfPresent(thumbnailURL, forKey: .thumbnailURL)
        try container.encode(category, forKey: .category)
        try container.encode(orientation, forKey: .orientation)
        try container.encode(aspectRatio, forKey: .aspectRatio)
        try container.encode(author, forKey: .author)
        try container.encode(tags, forKey: .tags)
        try container.encode(isLocal, forKey: .isLocal)
    }

    public func resolvedURL(baseURL: URL? = nil) -> URL? {
        if entryPoint.hasPrefix("http://") || entryPoint.hasPrefix("https://") {
            return URL(string: entryPoint)
        }
        let base = baseURL ?? GameGramAPIClient.shared.baseURL
        return URL(string: entryPoint, relativeTo: base)?.absoluteURL
    }
}

public extension GameItem {
    static let sampleCyberLeap = GameItem(
        id: "cyber-leap",
        title: "Cyber Leap",
        description: "High-energy vertical arcade hopper in a neon cyberpunk grid.",
        version: "1.0.0",
        entryPoint: "/games/cyber-leap/index.html",
        thumbnailURL: "/games/cyber-leap/thumbnail.png",
        category: "arcade",
        orientation: "portrait",
        aspectRatio: "9:16",
        author: "GameGram Studio",
        tags: ["arcade", "jump", "neon", "cyberpunk"],
        isLocal: false
    )

    static let sampleTapSpeed = GameItem(
        id: "tap-speed",
        title: "Tap Speed Blitz",
        description: "Tap as fast as you can in 10 seconds to set the record!",
        version: "1.0.0",
        entryPoint: "/games/tap-speed/index.html",
        thumbnailURL: "/games/tap-speed/thumbnail.png",
        category: "arcade",
        orientation: "portrait",
        aspectRatio: "9:16",
        author: "GameGram Studio",
        tags: ["arcade", "reflexes", "fast"],
        isLocal: false
    )

    static let sampleMemoryMatch = GameItem(
        id: "memory-match",
        title: "Neon Memory Match",
        description: "Flip and match cyber cards before time runs out!",
        version: "1.0.0",
        entryPoint: "/games/memory-match/index.html",
        thumbnailURL: "/games/memory-match/thumbnail.png",
        category: "puzzle",
        orientation: "portrait",
        aspectRatio: "9:16",
        author: "GameGram Studio",
        tags: ["puzzle", "memory", "brain"],
        isLocal: false
    )

    static let sampleNeonPong = GameItem(
        id: "neon-pong",
        title: "Neon Pong",
        description: "Single player pong against a wall.",
        version: "1.0.0",
        entryPoint: "/games/neon-pong/index.html",
        thumbnailURL: "/games/neon-pong/thumbnail.png",
        category: "arcade",
        orientation: "portrait",
        aspectRatio: "9:16",
        author: "GameGram Studio",
        tags: ["arcade", "pong"],
        isLocal: false
    )

    static let sampleFlappyBox = GameItem(
        id: "flappy-box",
        title: "Flappy Box",
        description: "Tap to fly.",
        version: "1.0.0",
        entryPoint: "/games/flappy-box/index.html",
        thumbnailURL: "/games/flappy-box/thumbnail.png",
        category: "arcade",
        orientation: "portrait",
        aspectRatio: "9:16",
        author: "GameGram Studio",
        tags: ["arcade", "flappy"],
        isLocal: false
    )

    static let sampleCyberSnake = GameItem(
        id: "cyber-snake",
        title: "Cyber Snake",
        description: "Grid based snake.",
        version: "1.0.0",
        entryPoint: "/games/cyber-snake/index.html",
        thumbnailURL: "/games/cyber-snake/thumbnail.png",
        category: "arcade",
        orientation: "portrait",
        aspectRatio: "9:16",
        author: "GameGram Studio",
        tags: ["arcade", "snake"],
        isLocal: false
    )

    static let sampleColorMatch = GameItem(
        id: "color-match",
        title: "Color Match",
        description: "Tap to switch colors.",
        version: "1.0.0",
        entryPoint: "/games/color-match/index.html",
        thumbnailURL: "/games/color-match/thumbnail.png",
        category: "puzzle",
        orientation: "portrait",
        aspectRatio: "9:16",
        author: "GameGram Studio",
        tags: ["puzzle", "color"],
        isLocal: false
    )

    static let sampleReactionTimer = GameItem(
        id: "reaction-timer",
        title: "Reaction Timer",
        description: "Tap when green.",
        version: "1.0.0",
        entryPoint: "/games/reaction-timer/index.html",
        thumbnailURL: "/games/reaction-timer/thumbnail.png",
        category: "arcade",
        orientation: "portrait",
        aspectRatio: "9:16",
        author: "GameGram Studio",
        tags: ["arcade", "reaction"],
        isLocal: false
    )

    static let sampleGames: [GameItem] = [
        sampleCyberLeap,
        sampleTapSpeed,
        sampleMemoryMatch,
        sampleNeonPong,
        sampleFlappyBox,
        sampleCyberSnake,
        sampleColorMatch,
        sampleReactionTimer
    ]
}

public struct GamesResponse: Codable, Sendable {
    public let games: [GameItem]
    public let total: Int?

    public init(games: [GameItem], total: Int? = nil) {
        self.games = games
        self.total = total ?? games.count
    }
}
