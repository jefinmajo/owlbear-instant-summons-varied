# Deploying Varied Summons

This repo is a GitHub fork of
[Instant Summons](https://github.com/christian-doucette/owlbear-instant-summons),
so the fork relationship already exists. Pushing to `main` updates the fork;
deploying is a separate step because Owlbear loads the built `dist/` folder, not
the source.

## Current deployment

```
https://jefinmajo.github.io/owlbear-instant-summons-varied/manifest.json
```

Served from the `gh-pages` branch of this repo.

## Deploying an update

The manifest needs fully qualified asset URLs, which are generated at build time
rather than committed:

```
npm run build
node scripts/write-manifest.mjs https://jefinmajo.github.io/owlbear-instant-summons-varied
node scripts/check-deploy.mjs https://jefinmajo.github.io/owlbear-instant-summons-varied
```

Then publish `dist/` to `gh-pages`:

```
git subtree push --prefix dist origin gh-pages
```

`dist/` is gitignored, so if `subtree` complains, publish it from a temp clone
instead:

```bash
cp -r dist /tmp/deploy && cd /tmp/deploy
git init && git checkout -b gh-pages
git add -A && git commit -m "Deploy"
git remote add origin https://github.com/jefinmajo/owlbear-instant-summons-varied.git
git push -f origin gh-pages
```

Pages rebuilds automatically (about a minute).

## Hosting it somewhere else

Any static host works. Cloudflare Pages is a good alternative:

```
npm run build
node scripts/write-manifest.mjs https://<your-base>
npx wrangler pages deploy dist --project-name varied-summons
```

## Adding it to Owlbear

Copy your manifest URL and paste it into Owlbear Rodeo under **Settings →
Extensions → Add Custom Extension**. You must be the GM.

Rooms you already created also need it enabled under **Room settings →
Extensions**.

## Verifying a deployment

`scripts/check-deploy.mjs <base>` HEAD-checks every asset and flags
root-absolute paths. That class of bug fails quietly: the manifest loads, but the
background page never registers its tool, so the extension appears installed with
no sidebar icon.

Note that GitHub Pages caches everything for up to ten minutes
(`Cache-Control: max-age=600`, not configurable). When checking immediately after
a deploy, append a cache-busting query string to see the origin's real state:

```
curl -s "https://<base>/manifest.json?cb=$(date +%s)"
```

That tells you what the server has. A plain request may still return the previous
build for a few minutes; that is the CDN, not a failed deploy.

You can also spot-check by hand:

```
curl -s https://<base>/manifest.json
curl -s -o /dev/null -w "%{http_code}\n" https://<base>/token-variants.json
```

Both should return 200. `token-variants.json` is ~122 KB (19 KB gzipped), so
compression should be on — Cloudflare and GitHub Pages both enable it by default.
