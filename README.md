# Mapquest

A 3D terrain you can walk around, built from grayscale height map images with plain JavaScript and WebGL 2.

Started in CS 488 (Computer Graphics, Spring 2022) at James Madison University and finished later as a side project.

**[Open it](https://gidedr44.github.io/mapquest/)**

## Run it

```
npm install
npm start
```

## Controls

| Input | What it does |
| --- | --- |
| `W` `A` `S` `D` or arrow keys | Walk |
| `Shift` | Run while held |
| `Q` and `E` | Turn |
| Click, then move the mouse | Look around (`Esc` to stop) |

It needs a keyboard, so it doesn't work on a phone.

## How it works

Each pixel of the height map becomes one point of the ground, and brighter pixels are higher. The camera blends the four nearest heights to stay at eye level as you walk. To add a terrain, put an image in `heightmaps` and add it to `MAPS` in `main.js`.
