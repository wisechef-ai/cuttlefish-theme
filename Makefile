# cuttlefish-theme: canonical commands.
SHELL := /bin/bash
.ONESHELL:
.SHELLFLAGS := -eu -o pipefail -c
PY ?= .venv/bin/python
NODE ?= node
# Strict: a missing Hermes fails the suite instead of skipping the test that needs it. CI runs with CF_STRICT=0.
CF_STRICT ?= 1
export CF_STRICT
# An inherited PYTHONPATH would shadow the venv's own packages.
unexport PYTHONPATH

.PHONY: help setup build lint unit contract test clean

help:
	@echo "make setup      the dev dependencies (.venv, desktop/node_modules)"
	@echo "make test       THE gate: lint + unit + acceptance contract"
	@echo "make build      desktop/src -> desktop/plugin.js (deterministic)"

setup:
	python3 -m venv .venv
	.venv/bin/pip install -q -r requirements-dev.txt
	npm ci --prefix desktop --no-audit --no-fund

build:
	$(NODE) desktop/build.mjs

lint:
	$(PY) -m ruff check .
	$(NODE) --check desktop/plugin.js
	cd desktop && $(NODE) node_modules/typescript/bin/tsc --noEmit -p .

unit:
	$(NODE) --test desktop/test/unit/*.test.ts desktop/test/unit/adapters/*.test.ts
	$(PY) -m pytest tests/unit -q -rs -p no:cacheprovider

contract:
	$(NODE) --test desktop/test/acceptance/*.test.ts
	$(PY) -m pytest tests/acceptance -q -rs -p no:cacheprovider

test: lint unit contract

clean:
	find . -name '__pycache__' -type d -prune -not -path './.venv/*' -exec rm -rf {} + ; rm -rf .pytest_cache .ruff_cache
