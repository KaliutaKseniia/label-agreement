# Label Agreement

Compare how two reviewers label the same text. The report measures agreement across the dataset and lets you open any populated matrix cell to read the examples behind it. [Open the live demo](https://kaliutakseniia.github.io/label-agreement/).

## Try the sample

The demo opens with 24 synthetic support tickets labeled **Account**, **Billing**, **Delivery** or **Returns**. The reviewers agree on 18 of them (75%). Select the **2** in the **Delivery** row and **Returns** column. Both tickets describe a parcel sent back before it reached the customer. These examples give a review team a concrete question for its labeling guide. Who handles a return that the customer never initiated?

![The Delivery-to-Returns matrix cell selected with its two support tickets displayed beside it](./preview.png)

## Bring your own data

Choose **Import CSV** and select a UTF-8 file with a header and one paired review per row. The browser reads the file locally and keeps it in memory for the current tab. [Download the sample CSV](./sample.csv).

```csv
id,text,reviewer_a,reviewer_b
T-01,My parcel was sent back before delivery.,Delivery,Returns
T-02,I need a copy of the receipt.,Billing,Billing
```

Each row needs a unique ID, text and two labels. Column order is flexible, and additional named columns are allowed. Labels are case-sensitive after surrounding whitespace is trimmed. The reader supports quoted commas, line breaks and doubled quotation marks. A rejected import shows the problem and keeps the previous report available.

## Reading the report

- **Observed agreement** is the proportion of items for which both labels match.
- **Cohen’s κ** adjusts the observed agreement for the overlap expected from each reviewer's label frequencies. For the sample, expected agreement is 0.25 and κ is (0.75 − 0.25) / (1 − 0.25), or 0.67. If both reviewers assign the same single label throughout, κ is undefined and the report shows **N/A**. [Metric definition](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.cohen_kappa_score.html).
- **Label matrix** counts ordered pairs. Reviewer A supplies the rows and reviewer B supplies the columns. When a dataset has more than six labels, the axis selectors let you browse all of them. Every score uses the full dataset.

## Run locally

From the repository directory, start a static server. Python 3 provides one.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/` in a browser. To run the tests, use Node.js 20 or newer.

```sh
node --test agreement.test.mjs
```

The project uses native JavaScript modules, HTML and CSS. The calculation and CSV reader live in [agreement.mjs](./agreement.mjs). The browser interactions live in [app.mjs](./app.mjs).

Built with AI assistance as an independent portfolio project.
