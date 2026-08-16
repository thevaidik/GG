package static

import "embed"

// GamesFS embeds all mini-game assets under the games/ directory.
//
//go:embed games/*
var GamesFS embed.FS
