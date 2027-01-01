cd "$(dirname "$0")"; npx esbuild src/main.js --bundle --minify --target=chrome90 --outfile=www/game.js --log-level=warning
