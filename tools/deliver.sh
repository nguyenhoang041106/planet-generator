#!/bin/sh
# Copies the tracked files and the history to a folder: tools/deliver.sh <folder>
set -e
git archive HEAD | tar -x -C "$1"
