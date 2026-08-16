package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"gamegram/backend/internal/api"
	"gamegram/backend/internal/lambda"
	"gamegram/backend/internal/store"
	"gamegram/backend/static"
)

func main() {
	gameStore := store.NewStore()
	runtimeAPI := os.Getenv("AWS_LAMBDA_RUNTIME_API")

	environment := "standalone"
	if runtimeAPI != "" {
		environment = "aws-lambda"
	}

	router := api.NewRouter(gameStore, static.GamesFS, environment)

	// Mode 1: AWS Lambda Custom Runtime (provided.al2023)
	if runtimeAPI != "" {
		log.Printf("Starting GameGram AWS Lambda Custom Runtime (API: %s)", runtimeAPI)
		lambda.StartRuntimeLoop(router, runtimeAPI)
		return
	}

	// Mode 2: Standalone HTTP Server
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	server := &http.Server{
		Addr:         ":" + port,
		Handler:      router,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)

	go func() {
		log.Printf("GameGram Standalone HTTP Server listening on http://0.0.0.0:%s", port)
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Server listen error: %v", err)
		}
	}()

	<-stop
	log.Println("Shutting down server gracefully...")

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := server.Shutdown(ctx); err != nil {
		log.Printf("Server shutdown error: %v", err)
	}
	log.Println("Server stopped cleanly")
}
