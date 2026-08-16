package store

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"sort"
	"sync"
	"time"

	"gamegram/backend/internal/models"
)

var (
	// ErrGameNotFound is returned when a requested game ID does not exist.
	ErrGameNotFound = errors.New("game not found")
	// ErrInvalidPlayerID is returned when a score submission lacks a valid player_id.
	ErrInvalidPlayerID = errors.New("player_id is required")
	// ErrInvalidScore is returned when a score submission is negative.
	ErrInvalidScore = errors.New("score must be a non-negative number")
)

// Store provides a thread-safe in-memory repository for mini-games and scores.
type Store struct {
	mu        sync.RWMutex
	games     map[string]models.Game
	gameOrder []string
	scores    map[string][]models.ScoreEntry
}

// NewStore initializes a new Store populated with default seed games.
func NewStore() *Store {
	s := &Store{
		games:     make(map[string]models.Game),
		gameOrder: make([]string, 0),
		scores:    make(map[string][]models.ScoreEntry),
	}
	s.seedDefaultGames()
	return s
}

// seedDefaultGames populates the catalogue with default games.
func (s *Store) seedDefaultGames() {
	defaults := []models.Game{
		{
			ID:           "cyber-leap",
			Title:        "Cyber Leap",
			Description:  "High-energy vertical arcade hopper in a neon cyberpunk grid.",
			Version:      "1.0.0",
			EntryPoint:   "/games/cyber-leap/index.html",
			URL:          "/games/cyber-leap/",
			ThumbnailURL: "/games/cyber-leap/thumbnail.png",
			Category:     "arcade",
			Orientation:  "portrait",
			AspectRatio:  "9:16",
			Author:       "GameGram Studio",
			Tags:         []string{"arcade", "jump", "neon", "cyberpunk"},
			CreatedAt:    "2026-08-16T00:00:00Z",
		},
		{
			ID:           "tap-speed",
			Title:        "Tap Speed Blitz",
			Description:  "Tap as fast as you can in 10 seconds to set the record!",
			Version:      "1.0.0",
			EntryPoint:   "/games/tap-speed/index.html",
			URL:          "/games/tap-speed/",
			ThumbnailURL: "/games/tap-speed/thumbnail.png",
			Category:     "arcade",
			Orientation:  "portrait",
			AspectRatio:  "9:16",
			Author:       "GameGram Studio",
			Tags:         []string{"arcade", "reflexes", "fast"},
			CreatedAt:    "2026-08-16T00:00:00Z",
		},
		{
			ID:           "memory-match",
			Title:        "Neon Memory Match",
			Description:  "Flip and match cyber cards before time runs out!",
			Version:      "1.0.0",
			EntryPoint:   "/games/memory-match/index.html",
			URL:          "/games/memory-match/",
			ThumbnailURL: "/games/memory-match/thumbnail.png",
			Category:     "puzzle",
			Orientation:  "portrait",
			AspectRatio:  "9:16",
			Author:       "GameGram Studio",
			Tags:         []string{"puzzle", "memory", "brain"},
			CreatedAt:    "2026-08-16T00:00:00Z",
		},
		{
			ID:           "neon-pong",
			Title:        "Neon Pong",
			Description:  "Single player pong against a wall.",
			Version:      "1.0.0",
			EntryPoint:   "/games/neon-pong/index.html",
			URL:          "/games/neon-pong/",
			ThumbnailURL: "/games/neon-pong/thumbnail.png",
			Category:     "arcade",
			Orientation:  "portrait",
			AspectRatio:  "9:16",
			Author:       "GameGram Studio",
			Tags:         []string{"arcade", "pong"},
			CreatedAt:    "2026-08-16T00:00:00Z",
		},
		{
			ID:           "flappy-box",
			Title:        "Flappy Box",
			Description:  "Tap to fly.",
			Version:      "1.0.0",
			EntryPoint:   "/games/flappy-box/index.html",
			URL:          "/games/flappy-box/",
			ThumbnailURL: "/games/flappy-box/thumbnail.png",
			Category:     "arcade",
			Orientation:  "portrait",
			AspectRatio:  "9:16",
			Author:       "GameGram Studio",
			Tags:         []string{"arcade", "flappy"},
			CreatedAt:    "2026-08-16T00:00:00Z",
		},
		{
			ID:           "cyber-snake",
			Title:        "Cyber Snake",
			Description:  "Grid based snake.",
			Version:      "1.0.0",
			EntryPoint:   "/games/cyber-snake/index.html",
			URL:          "/games/cyber-snake/",
			ThumbnailURL: "/games/cyber-snake/thumbnail.png",
			Category:     "arcade",
			Orientation:  "portrait",
			AspectRatio:  "9:16",
			Author:       "GameGram Studio",
			Tags:         []string{"arcade", "snake"},
			CreatedAt:    "2026-08-16T00:00:00Z",
		},
		{
			ID:           "color-match",
			Title:        "Color Match",
			Description:  "Tap to switch colors.",
			Version:      "1.0.0",
			EntryPoint:   "/games/color-match/index.html",
			URL:          "/games/color-match/",
			ThumbnailURL: "/games/color-match/thumbnail.png",
			Category:     "puzzle",
			Orientation:  "portrait",
			AspectRatio:  "9:16",
			Author:       "GameGram Studio",
			Tags:         []string{"puzzle", "color"},
			CreatedAt:    "2026-08-16T00:00:00Z",
		},
		{
			ID:           "reaction-timer",
			Title:        "Reaction Timer",
			Description:  "Tap when green.",
			Version:      "1.0.0",
			EntryPoint:   "/games/reaction-timer/index.html",
			URL:          "/games/reaction-timer/",
			ThumbnailURL: "/games/reaction-timer/thumbnail.png",
			Category:     "arcade",
			Orientation:  "portrait",
			AspectRatio:  "9:16",
			Author:       "GameGram Studio",
			Tags:         []string{"arcade", "reaction"},
			CreatedAt:    "2026-08-16T00:00:00Z",
		},
	}

	for _, g := range defaults {
		s.games[g.ID] = g
		s.gameOrder = append(s.gameOrder, g.ID)
		s.scores[g.ID] = make([]models.ScoreEntry, 0)
	}
}

// GetGame retrieves game metadata by ID.
func (s *Store) GetGame(id string) (models.Game, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	g, exists := s.games[id]
	return g, exists
}

// GetAllGames returns all games in consistent registration order.
func (s *Store) GetAllGames() []models.Game {
	s.mu.RLock()
	defer s.mu.RUnlock()

	result := make([]models.Game, 0, len(s.gameOrder))
	for _, id := range s.gameOrder {
		if g, exists := s.games[id]; exists {
			result = append(result, g)
		}
	}
	return result
}

// RegisterGame registers or updates a game in the catalogue.
func (s *Store) RegisterGame(game models.Game) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, exists := s.games[game.ID]; !exists {
		s.gameOrder = append(s.gameOrder, game.ID)
		s.scores[game.ID] = make([]models.ScoreEntry, 0)
	}
	s.games[game.ID] = game
}

// SubmitScore validates, records, and ranks a new score submission.
func (s *Store) SubmitScore(sub models.ScoreSubmission) (models.ScoreResponse, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, exists := s.games[sub.GameID]; !exists {
		return models.ScoreResponse{}, ErrGameNotFound
	}
	if sub.PlayerID == "" {
		return models.ScoreResponse{}, ErrInvalidPlayerID
	}
	if sub.Score < 0 {
		return models.ScoreResponse{}, ErrInvalidScore
	}

	playerName := sub.PlayerName
	if playerName == "" {
		playerName = "Anonymous Player"
	}

	randomBytes := make([]byte, 4)
	_, _ = rand.Read(randomBytes)
	scoreID := "sc_" + hex.EncodeToString(randomBytes)

	nowStr := time.Now().UTC().Format(time.RFC3339Nano)

	entry := models.ScoreEntry{
		ScoreID:     scoreID,
		GameID:      sub.GameID,
		PlayerID:    sub.PlayerID,
		PlayerName:  playerName,
		Score:       sub.Score,
		SessionID:   sub.SessionID,
		Metadata:    sub.Metadata,
		SubmittedAt: nowStr,
	}

	list := s.scores[sub.GameID]
	list = append(list, entry)

	// Sort descending by score, then ascending by submission timestamp
	sort.SliceStable(list, func(i, j int) bool {
		if list[i].Score != list[j].Score {
			return list[i].Score > list[j].Score
		}
		return list[i].SubmittedAt < list[j].SubmittedAt
	})

	s.scores[sub.GameID] = list

	// Determine 1-indexed rank
	rank := 1
	for idx, item := range list {
		if item.ScoreID == scoreID {
			rank = idx + 1
			break
		}
	}

	isHighScore := (rank == 1)

	return models.ScoreResponse{
		Status:      "success",
		ScoreID:     scoreID,
		GameID:      sub.GameID,
		PlayerID:    sub.PlayerID,
		PlayerName:  playerName,
		Score:       sub.Score,
		Rank:        rank,
		IsHighScore: isHighScore,
		SubmittedAt: nowStr,
	}, nil
}

// GetLeaderboard retrieves top ranked scores for a game with a limit.
func (s *Store) GetLeaderboard(gameID string, limit int) (models.LeaderboardResponse, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	if _, exists := s.games[gameID]; !exists {
		return models.LeaderboardResponse{}, ErrGameNotFound
	}

	if limit <= 0 {
		limit = 10
	} else if limit > 100 {
		limit = 100
	}

	list := s.scores[gameID]
	totalEntries := len(list)

	count := limit
	if count > totalEntries {
		count = totalEntries
	}

	entries := make([]models.LeaderboardEntry, 0, count)
	for i := 0; i < count; i++ {
		entries = append(entries, models.LeaderboardEntry{
			Rank:        i + 1,
			ScoreID:     list[i].ScoreID,
			PlayerID:    list[i].PlayerID,
			PlayerName:  list[i].PlayerName,
			Score:       list[i].Score,
			SubmittedAt: list[i].SubmittedAt,
		})
	}

	return models.LeaderboardResponse{
		GameID:       gameID,
		Leaderboard:  entries,
		TotalEntries: totalEntries,
	}, nil
}

// GamesCount returns the total number of registered games.
func (s *Store) GamesCount() int {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return len(s.games)
}

// Reset clears all recorded scores across all games.
func (s *Store) Reset() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for k := range s.scores {
		s.scores[k] = make([]models.ScoreEntry, 0)
	}
}
