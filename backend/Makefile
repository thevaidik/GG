.PHONY: all build build-linux build-linux-arm package test test-race cover clean run

BINARY_NAME=server
LAMBDA_BINARY=bootstrap
ZIP_NAME=function.zip

all: test build

build:
	@mkdir -p bin
	go build -o bin/$(BINARY_NAME) ./cmd/server

build-linux:
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -ldflags="-s -w" -o $(LAMBDA_BINARY) ./cmd/server

build-linux-arm:
	GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -ldflags="-s -w" -o $(LAMBDA_BINARY) ./cmd/server

package: build-linux
	zip -j $(ZIP_NAME) $(LAMBDA_BINARY)
	@echo "Packaged $(ZIP_NAME) successfully"

test:
	go test -v ./...

test-race:
	go test -v -race ./...

cover:
	go test -v -race -coverprofile=coverage.out ./...
	go tool cover -func=coverage.out

run:
	PORT=8080 go run ./cmd/server

clean:
	rm -rf bin $(LAMBDA_BINARY) $(ZIP_NAME) coverage.out
