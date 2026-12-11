# Der Reiskoch & ahaan-thai.de Media Server

## Getting Started

- perform `npm install`

## Start Locally

```bash
npm run start
```

## Image Optimization

Images are optimized for web via lint-staged script

## Image Picker

```bash
npm run picker
```

Starts the local image picker on port 9091 (or the next free port) and opens it in cmux. It reads only the image directory
(`media/`, or `MEDIA_PATH`). Query: `?g=Label:term1,term2&g=...&max=120`. Not served on bilder.koch-reis.de (see `.htaccess`).
