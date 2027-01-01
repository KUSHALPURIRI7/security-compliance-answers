# Security & Compliance Answer Library

> CiteTrust is a B2B app that drafts security-questionnaire answers from a company's own policies, with a citation behind every answer, and offers a public trust page. https://citetrust-app.cloud.run

Live site: https://kushalpuriri7.github.io/security-compliance-answers/

270 guides covering 54 common security-questionnaire questions across SOC 2, ISO/IEC 27001:2022, India's DPDP Act, GDPR and HIPAA. Each guide explains what the question is asking, cites the relevant requirements, gives a sample answer template and lists evidence reviewers may expect.

CiteTrust drafts security-questionnaire answers from a company's own policies: https://citetrust-app.cloud.run

## Usage

1. Open the [live library](https://kushalpuriri7.github.io/security-compliance-answers/).
2. Choose a language: English, [Spanish](https://kushalpuriri7.github.io/security-compliance-answers/es/), [German](https://kushalpuriri7.github.io/security-compliance-answers/de/), [French](https://kushalpuriri7.github.io/security-compliance-answers/fr/), [Portuguese](https://kushalpuriri7.github.io/security-compliance-answers/pt/) or [Japanese](https://kushalpuriri7.github.io/security-compliance-answers/ja/).
3. Choose a framework or search for your question, then open the guide.
4. Adapt the sample answer template to what your organisation actually does, and gather the evidence listed in the guide.

To run the library locally, clone this repository and build it:

```sh
git clone https://github.com/KUSHALPURIRI7/security-compliance-answers.git
cd security-compliance-answers
node build.mjs
mkdir -p /tmp/answer-library-preview
ln -sfn "$PWD/docs" /tmp/answer-library-preview/security-compliance-answers
python3 -m http.server 8000 --directory /tmp/answer-library-preview
```

Then open http://localhost:8000/security-compliance-answers/.

## Build

Node.js 20 or later, no dependencies. Run:

```sh
node build.mjs
```

This writes the static site to `docs/`. GitHub Pages publishes the `docs` folder of the `main` branch.

- `src/topics.mjs`: questions and their mappings to each framework
- `src/reference.mjs`: hand-built citation reference table and official sources
- `drafts/`: page content drafted with help from Gemini
- `validate.mjs`: structural, citation and similarity checks (`node validate.mjs`)

## Submit the sitemap to Google Search Console

This requires Kushal Puri's Google account.

1. Sign in to [Google Search Console](https://search.google.com/search-console) with Kushal's Google account.
2. Add a **URL prefix** property with the exact value `https://kushalpuriri7.github.io/security-compliance-answers/`.
3. Verify ownership. One way is the **HTML file** method: download the verification file from Search Console, place it in `docs/`, commit and push. Because `build.mjs` recreates `docs/`, add a step to copy that file into the build, or add the **HTML tag** verification meta tag to the `<head>` in `build.mjs` and rebuild. Then confirm the file or tag is live and click **Verify**.
4. Open the verified property, choose **Sitemaps** in the left menu, enter `sitemap.xml` (full URL: `https://kushalpuriri7.github.io/security-compliance-answers/sitemap.xml`) and click **Submit**.
5. Check that the sitemap status shows **Success** and review the discovered pages count. Use **URL inspection** on the home page or a hub page to request indexing if needed.

Note: search engines look for `robots.txt` at the root of a domain, so the copy in this project subdirectory does not control crawling of `kushalpuriri7.github.io`. The domain is open to crawling by default unless a root `robots.txt` says otherwise. Submitting the sitemap in Search Console tells Google about it directly. Bing Webmaster Tools can also import the same sitemap.

Submitting a sitemap does not guarantee indexing or rankings.

---

By Kushal Puri, founder of CiteTrust.

This library is general information, not legal advice.

## License

The library content and its translations are licensed under [Creative Commons Attribution 4.0 International](LICENSE). The build code is licensed under the [MIT License](LICENSE-MIT).
