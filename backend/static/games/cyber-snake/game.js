
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');

const grid = 20;
canvas.width = Math.floor(window.innerWidth / grid) * grid;
canvas.height = Math.floor(window.innerHeight / grid) * grid;

let isPlaying = false, loopId = null;
let count = 0;
let snake = { x: 160, y: 160, dx: grid, dy: 0, cells: [], maxCells: 4 };
let apple = { x: 320, y: 320 };
let score = 0;

window.bridge = new GameGramBridgeSDK('cyber-snake', '1.0.0');
bridge.on('start', () => { isPlaying = true; reset(); loop(); });
bridge.on('pause', () => { isPlaying = false; cancelAnimationFrame(loopId); });
bridge.on('resume', () => { isPlaying = true; loop(); });
bridge.on('restart', () => { isPlaying = true; reset(); loop(); });
bridge.ready();

// Touch controls (swipe)
let touchStartX = 0; let touchStartY = 0;
window.addEventListener('touchstart', e => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
});
window.addEventListener('touchend', e => {
    let dx = e.changedTouches[0].clientX - touchStartX;
    let dy = e.changedTouches[0].clientY - touchStartY;
    if(Math.abs(dx) > Math.abs(dy)) {
        if(dx > 0 && snake.dx === 0) { snake.dx = grid; snake.dy = 0; }
        else if(dx < 0 && snake.dx === 0) { snake.dx = -grid; snake.dy = 0; }
    } else {
        if(dy > 0 && snake.dy === 0) { snake.dy = grid; snake.dx = 0; }
        else if(dy < 0 && snake.dy === 0) { snake.dy = -grid; snake.dx = 0; }
    }
});

function getRandomInt(min, max) { return Math.floor(Math.random() * (max - min)) + min; }

function reset() {
    snake.x = 160; snake.y = 160; snake.cells = []; snake.maxCells = 4; snake.dx = grid; snake.dy = 0;
    score = 0; scoreEl.innerText = "Score: 0";
    apple.x = getRandomInt(0, canvas.width / grid) * grid;
    apple.y = getRandomInt(0, canvas.height / grid) * grid;
}

function loop() {
    if(!isPlaying) return;
    loopId = requestAnimationFrame(loop);
    if (++count < 6) return;
    count = 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    snake.x += snake.dx;
    snake.y += snake.dy;
    
    if (snake.x < 0 || snake.x >= canvas.width || snake.y < 0 || snake.y >= canvas.height) {
        isPlaying = false; bridge.gameOver(score); bridge.haptic('heavy'); return;
    }
    
    snake.cells.unshift({x: snake.x, y: snake.y});
    if (snake.cells.length > snake.maxCells) snake.cells.pop();
    
    ctx.fillStyle = 'red';
    ctx.fillRect(apple.x, apple.y, grid-1, grid-1);
    
    ctx.fillStyle = '#0f0';
    for(let i=0; i<snake.cells.length; i++) {
        let cell = snake.cells[i];
        ctx.fillRect(cell.x, cell.y, grid-1, grid-1);
        if (cell.x === apple.x && cell.y === apple.y) {
            snake.maxCells++;
            score++;
            scoreEl.innerText = "Score: " + score;
            bridge.scoreUpdate(score);
            bridge.haptic('light');
            apple.x = getRandomInt(0, canvas.width / grid) * grid;
            apple.y = getRandomInt(0, canvas.height / grid) * grid;
        }
        for (let j=i+1; j<snake.cells.length; j++) {
            if (cell.x === snake.cells[j].x && cell.y === snake.cells[j].y) {
                isPlaying = false; bridge.gameOver(score); bridge.haptic('heavy'); return;
            }
        }
    }
}
        