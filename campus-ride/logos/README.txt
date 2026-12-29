Private logo folder

1. Save each logo here with the exact file name from logos.json. PNG with a clear background works best.
2. In logos.json, change "_enabled": false to true.
3. Start the game again. Each logo appears on its building. A missing file is skipped.
4. To add a building, add a line to logos.json: "Name on the board": "file.png".

Vercel does not upload this folder (see .vercelignore). For GitHub, .gitignore also skips it.
Remove a line from those two files only for logos you have permission to publish.
