#!/usr/bin/env node
"use strict";

const parser = require('./lib/parser'),
    csvConverter = require('./lib/csv-converter'),
    argparse = require('argparse'),
    Promise = require('bluebird'),
    fs = Promise.promisifyAll(require('fs')),
    path = require('path');

const defaults = {
    accountPrefix: 'Assets:'
};

const argParser = new argparse.ArgumentParser({
    version: '0.1.0',
    addHelp: true,
    description: 'Financisto backup to ZenMoney CSV converter.'
});

argParser.addArgument('--account-prefix', {
    dest: 'accountPrefix',
    defaultValue: defaults.accountPrefix,
    help: 'Account prefix to use if the account name is not hierarchical. (default: "%(defaultValue)s")'
});

argParser.addArgument('filename', { help: 'Financisto backup file (.backup or .gz or plain text)' });

argParser.addArgument('output', {
    nargs: '?',
    help: 'Output CSV file path. If omitted, prints to stdout.'
});

const args = argParser.parseArgs();

const options = {
    accountPrefix: args.accountPrefix
};

parser.fromAnyFile(args.filename, options)
    .then(entities => {
        const csv = csvConverter.convert(entities);

        if (args.output) {
            return fs.writeFileAsync(args.output, csv, 'utf8');
        } else {
            console.log(csv);
        }
    })
    .then(() => process.exit(0))
    .catch(err => {
        console.error('Failed to convert:', err);
        process.exit(1);
    });
