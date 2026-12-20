# Seed Atlas — common tasks
PORT ?= 5000

.PHONY: run test golden

run:            ## start the app at http://localhost:$(PORT)
	node server.js $(PORT)

test:           ## golden tests (worlds and floor plans must not change)
	npm test

golden:         ## re-record golden fingerprints after an intentional generation change
	npm run golden:update
