
const msg = document.getElementById('msg');
let state = 'waiting'; // waiting, ready, done
let timeout = null;
let startTime = 0;
let isPlaying = false;

window.bridge = new GameGramBridgeSDK('reaction-timer', '1.0.0');
bridge.on('start', () => { isPlaying = true; reset(); });
bridge.on('pause', () => { isPlaying = false; clearTimeout(timeout); });
bridge.on('resume', () => { if(state === 'waiting') reset(); else isPlaying = true; });
bridge.on('restart', () => { isPlaying = true; reset(); });
bridge.ready();

function reset() {
    clearTimeout(timeout);
    state = 'waiting';
    document.body.style.background = '#e74c3c';
    msg.innerText = "Wait for green...";
    
    timeout = setTimeout(() => {
        if(!isPlaying) return;
        state = 'ready';
        document.body.style.background = '#2ecc71';
        msg.innerText = "TAP NOW!";
        startTime = Date.now();
        bridge.haptic('light');
    }, Math.random() * 3000 + 1000);
}

function tap() {
    if(!isPlaying) return;
    if (state === 'waiting') {
        clearTimeout(timeout);
        state = 'done';
        msg.innerText = "Too early! Game Over.";
        document.body.style.background = '#000';
        bridge.gameOver(0);
        bridge.haptic('heavy');
    } else if (state === 'ready') {
        let reaction = Date.now() - startTime;
        state = 'done';
        msg.innerText = reaction + " ms!";
        document.body.style.background = '#3498db';
        let score = Math.max(0, 1000 - reaction);
        bridge.scoreUpdate(score);
        bridge.gameOver(score);
        bridge.haptic('success');
    }
}

window.addEventListener('touchstart', tap);
window.addEventListener('mousedown', tap);
        