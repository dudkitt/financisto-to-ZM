"use strict";

const FIXED_INT = 100;

function escapeCsv(value) {
    if (value == null) return '';
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function formatAmount(amount) {
    const value = Math.abs(amount) / FIXED_INT;
    return value.toFixed(2);
}

function getCategoryName(category) {
    if (!category || !category.name) return '';
    // ZenMoney не поддерживает иерархические категории через ":",
    // заменяем ":" на " / " для плоской структуры
    return category.name.replace(/:/g, ' / ');
}

function getAccountTitle(account) {
    if (!account) return '';
    return account.title || '';
}

function convertTransaction(entities, transaction) {
    const options = entities.options;

    // Пропускаем шаблоны и дочерние (split) транзакции
    if (transaction.is_template || transaction.parent) return null;

    const date = transaction.datetime.format('DD/MM/YYYY');
    const payee = transaction.payee ? transaction.payee.title : '';
    const note = transaction.note || '';

    // Перевод между двумя счетами
    if (transaction.from_account && transaction.to_account) {
        return {
            time: +transaction.datetime,
            row: {
                date,
                category: '',
                payee,
                comment: note,
                accountOut: getAccountTitle(transaction.from_account),
                amountOut: formatAmount(Math.abs(transaction.from_amount)),
                accountIn: getAccountTitle(transaction.to_account),
                amountIn: formatAmount(Math.abs(transaction.to_amount)),
                currency: transaction.from_account.currency
                    ? transaction.from_account.currency.name
                    : '',
                currencyIn: transaction.to_account.currency
                    ? transaction.to_account.currency.name
                    : ''
            }
        };
    }

    // Split-транзакция — разворачиваем в отдельные строки
    if (transaction.splits && transaction.splits.length > 0) {
        return transaction.splits.map(split => {
            const splitNote = [note, split.note].filter(Boolean).join('; ');
            const category = getCategoryName(split.category);
            const amount = Math.abs(split.from_amount);

            if (split.to_account) {
                // Split-перевод
                return {
                    time: +transaction.datetime,
                    row: {
                        date,
                        category,
                        payee,
                        comment: splitNote,
                        accountOut: getAccountTitle(transaction.from_account),
                        amountOut: formatAmount(amount),
                        accountIn: getAccountTitle(split.to_account),
                        amountIn: formatAmount(Math.abs(split.to_amount || amount)),
                        currency: transaction.from_account.currency
                            ? transaction.from_account.currency.name
                            : '',
                        currencyIn: split.to_account.currency
                            ? split.to_account.currency.name
                            : ''
                    }
                };
            }

            if (split.from_amount < 0) {
                // Split-расход (from_amount отрицательный = расход)
                return {
                    time: +transaction.datetime,
                    row: {
                        date,
                        category,
                        payee,
                        comment: splitNote,
                        accountOut: getAccountTitle(transaction.from_account),
                        amountOut: formatAmount(amount),
                        accountIn: '',
                        amountIn: '',
                        currency: transaction.from_account.currency
                            ? transaction.from_account.currency.name
                            : '',
                        currencyIn: ''
                    }
                };
            } else {
                // Split-доход
                return {
                    time: +transaction.datetime,
                    row: {
                        date,
                        category,
                        payee,
                        comment: splitNote,
                        accountOut: '',
                        amountOut: '',
                        accountIn: getAccountTitle(transaction.from_account),
                        amountIn: formatAmount(amount),
                        currency: '',
                        currencyIn: transaction.from_account.currency
                            ? transaction.from_account.currency.name
                            : ''
                    }
                };
            }
        });
    }

    // Простая транзакция (расход или доход)
    const category = getCategoryName(transaction.category);
    const amount = Math.abs(transaction.from_amount);

    if (transaction.from_amount < 0) {
        // Расход (from_amount отрицательный)
        return {
            time: +transaction.datetime,
            row: {
                date,
                category,
                payee,
                comment: note,
                accountOut: getAccountTitle(transaction.from_account),
                amountOut: formatAmount(amount),
                accountIn: '',
                amountIn: '',
                currency: transaction.from_account.currency
                    ? transaction.from_account.currency.name
                    : '',
                currencyIn: ''
            }
        };
    } else {
        // Доход (from_amount положительный)
        return {
            time: +transaction.datetime,
            row: {
                date,
                category,
                payee,
                comment: note,
                accountOut: '',
                amountOut: '',
                accountIn: getAccountTitle(transaction.from_account),
                amountIn: formatAmount(amount),
                currency: '',
                currencyIn: transaction.from_account.currency
                    ? transaction.from_account.currency.name
                    : ''
            }
        };
    }
}

function rowToCsvLine(row) {
    const fields = [
        row.date,
        row.category,
        row.payee,
        row.comment,
        row.accountOut,
        row.amountOut,
        row.currency,
        row.accountIn,
        row.amountIn,
        row.currencyIn
    ];
    return fields.map(escapeCsv).join(',');
}

function convert(entities) {
    const header = [
        'Дата',
        'Категория',
        'Получатель',
        'Комментарий',
        'Счёт',
        'Сумма (расход)',
        'Валюта (расход)',
        'Счёт-получатель',
        'Сумма (доход)',
        'Валюта (доход)'
    ].map(escapeCsv).join(',');

    const rows = [];

    entities['transaction'].forEach(transaction => {
        const result = convertTransaction(entities, transaction);
        if (!result) return;

        if (Array.isArray(result)) {
            result.forEach(r => { if (r) rows.push(r); });
        } else {
            rows.push(result);
        }
    });

    rows.sort((a, b) => a.time - b.time);

    const lines = [header];
    rows.forEach(r => lines.push(rowToCsvLine(r.row)));

    return lines.join('\n');
}

module.exports = {
    convert: convert
};
