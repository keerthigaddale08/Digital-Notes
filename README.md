# Margin — Digital Notes Organizer

A browser-only notes organizer built with HTML, CSS, and vanilla JavaScript. No Node.js, Python, build step, or server is required.

## Run

Open `index.html` in a modern browser. Notes are saved automatically in that browser on the current device.

## Features

- Create notes with titles, subject and chapter fields, rich-text formatting, links, checklists, and note colors.
- Upload images and add sketches with the drawing pad.
- Organize notes by subject and chapter list; search, filter, sort, pin, and complete topics.
- Copy a note for Google Docs or open a new Google Doc and paste it.
- Export a JSON backup of all notes.

## Image folder and browser permissions

Browsers do not let a page write to a project folder silently. Uploaded images are saved with the note in browser storage. Use **Save images** to choose a project folder; supported browsers create an `image` subfolder and write the note’s images there. If folder access is unavailable, the browser downloads the images for you to place in that folder.

Google Docs does not accept direct writes from a standalone local webpage. The Google Docs action opens Docs and copies the note when clipboard access is available; paste the copied content into the document.
This is just a HTML Project

