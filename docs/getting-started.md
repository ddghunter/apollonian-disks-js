# Getting Started

This page takes you from nothing installed to a running program that
generates an Apollonian packing. It assumes no programming experience. It
takes about fifteen minutes.

You will:

1. [Install Node](#1-install-node)
2. [Open a terminal](#2-open-a-terminal)
3. [Download this project](#3-download-this-project)
4. [Set it up](#4-set-it-up)
5. [Run the example](#5-run-the-example)
6. [Write your own](#6-write-your-own)

## 1. Install Node

This library is written for JavaScript. **Node** is the program that runs
JavaScript on your computer, outside a web browser. Installing it also
installs **npm**, a tool that downloads the other pieces a project needs.

You need Node version 20 or newer.

Go to [nodejs.org](https://nodejs.org), download the version marked **LTS**,
open the file, and accept the defaults.

**If you already use conda** (Anaconda or Miniconda), skip this step. The
project comes with an environment file that installs Node for you, and you
will use it in step 4.

## 2. Open a terminal

A terminal is a window where you type commands instead of clicking.

- **Mac:** open the **Terminal** app (press Command and Space, type
  "Terminal", press Return).
- **Windows:** open **Command Prompt** from the Start menu. Use Command
  Prompt and not PowerShell, which may refuse to run `npm` until a setting is
  changed.
- **Linux:** open your terminal application.

If you installed Node in step 1, check that it worked by typing this and
pressing Return. (With conda, you will do this check in step 4.)

```sh
node --version
```

You should see a version number such as `v22.11.0`. The first number must be
20 or more. If you see "command not found" or "not recognized", close the
terminal, open a new one and try again; if it still fails, repeat step 1.

## 3. Download this project

On the project's GitHub page, click the green **Code** button, then
**Download ZIP**. Unzip the file somewhere you can find it, such as your
Documents folder. You will get a folder named `apollonian-disks-js-main` or
similar.

If you already use Git, you can clone the repository instead.

## 4. Set it up

In the terminal, move into the folder you just unzipped. Type `cd` followed by
a space, then drag the folder from your file browser onto the terminal window
and press Return. The line will look something like this:

```sh
cd Documents/apollonian-disks-js-main
```

**Conda only.** Create the project's environment, which installs Node, and
switch to it:

```sh
conda env create -f environment.yml
```

```sh
conda activate apollonian-disks
```

You only create the environment once, but you need to run the `conda activate`
line each time you open a new terminal. `node --version` should now print a
version starting with `v22`.

**Everyone.** Download what the project needs. This can take a minute and
prints a lot of text:

```sh
npm install
```

Then build the library:

```sh
npm run build
```

You only need to run `npm install` and `npm run build` once.

## 5. Run the example

```sh
node examples/apollonian-window.mjs
```

You should see:

```txt
56 disks, 162 tangencies
  curvature -1: 1
  curvature 2: 2
  curvature 3: 2
  curvature 6: 4
  ...
last disk: center (1/22, 18/55), radius 1/110
```

That is an Apollonian packing three layers deep: 56 disks, with a count of how
many have each curvature. The **curvature** of a disk is 1 divided by its
radius, so a larger curvature is a smaller disk. The one disk with curvature
-1 is the large circle that surrounds all the others; a negative sign means
"the others are inside this one".

Notice that the last line gives fractions, not decimals. Every number this
library produces is exact.

## 6. Write your own

Programs are plain text files. Use a plain text editor: **TextEdit** on Mac
(choose Format, then Make Plain Text), **Notepad** on Windows, or a code
editor such as [Visual Studio Code](https://code.visualstudio.com), which is
free and easier to work in.

Create a file named `my-first.mjs` inside the project's `examples` folder,
with this in it:

```js
import { ApollonianPacking, KocikDisk } from 'apollonian-disks';

// Three circles of radius 1, 2 and 3 that all touch each other.
const seed = [
  KocikDisk.fromEuclidean({ x: 0, y: 0, r: 1 }),
  KocikDisk.fromEuclidean({ x: 3, y: 0, r: 2 }),
  KocikDisk.fromEuclidean({ x: 0, y: 4, r: 3 }),
].map((disk) => disk.toPackingDisk());

const packing = new ApollonianPacking(seed, { maxDepth: 1 });
packing.generate();

console.log(`${packing.numDisks} disks`);
for (const disk of packing.kocikDisks) {
  console.log(`center (${disk.x.toFraction()}, ${disk.y.toFraction()})  radius ${disk.r.toFraction()}`);
}
```

Run it:

```sh
node examples/my-first.mjs
```

You should see:

```txt
5 disks
center (0, 0)  radius 1
center (3, 0)  radius 2
center (0, 4)  radius 3
center (21/23, 20/23)  radius 6/23
center (3, 4)  radius -6
```

The first three lines are the circles you started with. The library found the
two circles that touch all three: a small one that fits in the gap between
them, and a large one of radius 6 that surrounds them (the negative radius
again means "surrounds").

**Things to try**

- Change `maxDepth: 1` to `maxDepth: 2` or `3` and run it again. Each level
  fills the gaps left by the level before, and roughly triples the number of
  disks.
- Change the starting circles. They must all touch each other, and they must
  not overlap. If they don't, the library stops with a message saying which
  ones are wrong.
- Use fractions by writing them in quotes: `r: '1/2'`. A decimal such as `0.5`
  is refused, because the library only works with exact values.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `command not found: node` or `'node' is not recognized` | Node is not installed, or the terminal was open before you installed it. Open a new terminal. With conda, run `conda activate apollonian-disks`. |
| `conda env create` sits at "Solving environment" for many minutes | Your conda is old. Press Control and C to stop it, run `conda update -n base -c defaults conda`, and try again. |
| `Cannot find package 'apollonian-disks'` or `Cannot find module` | You skipped `npm run build`, or the file is not inside the project's `examples` folder. |
| `ENOENT` or `no such file or directory` | The terminal is not in the project folder. Repeat the `cd` step. |
| `Unsupported engine` or a syntax error from Node itself | Your Node is older than version 20. Install a newer one. |
| `Seed disks ... overlap` or a message about `three mutually tangent` disks | Your starting circles do not all touch. Check their centers and radii. |
| `is not an exact input` | You wrote a decimal. Write it as a fraction in quotes. |

## Where to go next

- The [guide](guide.md) explains everything the library can do: limits,
  saving a packing to a file, moving, scaling and inverting.
- The [README](../README.md) says what is finished and what is experimental.
