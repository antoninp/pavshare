# Security

## Reporting a problem

Please report anything that could expose or change a household's data
privately, through **Security → Report a vulnerability** on this repository,
and not in a public issue. Say what you found, how to reproduce it, and what
someone could do with it.

## What counts

- **[`firestore.rules`](./firestore.rules)**, first of all. They are the only
  thing between one household member and another's data, and between a
  stranger who signs up and anything at all: a way past them is the most
  serious problem there can be.
- Anything in the app that shows, sends or changes bills, payments, files or
  logins that the signed-in person should not reach.
- The backup and restore scripts and the workflows in this repository and in
  [`starter/`](./starter).

A household's own Firebase project, its settings and who it lets in are its
own to look after. Admin mode in the app is a guard against slips, not a
security boundary, so getting past it is only a problem if the rules then let
something through.

## Versions

Only the latest `main` is looked after. Each household runs the version it
has pinned and takes a fix by merging the update its repository is offered.

## What to expect

Pavshare is looked after in spare time, so there is no promised response
time. A report will be acknowledged, and a confirmed problem fixed on `main`
as soon as it can be, with credit to you if you would like it.
