# CSV Column Mapper

A small browser page for making a CSV file fit the tool you want to import it into. Rename columns, put them in a different order, and leave out the ones you don't need. Preview the result, then export it. A built-in preset turns common contact and lead exports into the columns [Simple Follow-up Tracker](https://github.com/haitamyoyo830-cpu/simple-followup-tracker) imports.

There is nothing to install and no account to create. The project is free and open-source under the [MIT License](LICENSE).

![CSV Column Mapper with fictional demo data](docs/screenshot.png)

## Example

Your website's contact form exports a CSV with columns like *Full Name*, *Organisation*, *E-mail Address*, *Lead Stage*, and *Next Contact*. The tracker expects *name*, *company*, *email*, *status*, and *next_follow_up*. You open the file here, choose the **Simple Follow-up Tracker** preset, and click **Apply preset**. It matches all seven tracker columns and switches off the ones the tracker doesn't use. You check the preview, click **Export mapped CSV**, and import the new file into the tracker.

## What it does

- Open a CSV by choosing it or dropping it on the page. Comma, semicolon, and tab separated files work.
- See every column with an example value from your file.
- Rename columns, switch them on or off, and move them up or down.
- Warnings for empty or duplicate column names before you export.
- A live preview of the first 20 rows of the new file.
- Export as a comma-separated CSV.
- A preset for Simple Follow-up Tracker that recognizes common names such as Full Name, Organisation, E-mail Address, Phone Number, Lead Stage, Next Contact, and Message.

## Run it

You need a current desktop or mobile browser. You do not need an internet connection after downloading.

1. On the GitHub page, click **Code**, then **Download ZIP**.
2. Unzip the file and put the folder somewhere permanent, such as Documents.
3. Double-click `index.html`.

If you use Git:

```bash
git clone https://github.com/haitamyoyo830-cpu/csv-column-mapper.git
```

Then open `index.html` in the new folder.

To serve it instead, for example on a local network or to use the sample file button:

```bash
python3 -m http.server
```

Then open http://localhost:8000. The **Try the sample file** button only works when the folder is served. Opening `index.html` directly still lets you choose the sample file yourself.

## Try the demo data

Serve the folder (see below) and click **Try the sample file**, or choose `sample-data/contact-form-export.csv` yourself. It's a fictional contact-form export. Every name is made up and the emails use example.com.

## Where your data lives

Your file is read and changed in this browser tab only. Nothing is uploaded or saved. Close the tab and it's gone.

## Limitations

- It changes columns, not the values in them. Use a spreadsheet to fix dates or text.
- Files up to 10 MB.
- Exports always use commas, with UTF-8 text.
- Only one preset so far. Rename columns by hand for anything else.

## Change it

It is plain HTML, CSS, and JavaScript with no build step and no dependencies. Edit a file and reload the page.

- `core.js`: reading and writing CSV, presets, mappings, and building the output
- `app.js`: loading files, the mapping table, the preview, and export
- `sample-data/contact-form-export.csv`: the fictional sample file
- `styles.css`: colors and layout

The optional tests need [Node.js](https://nodejs.org) 20 or newer. From the project folder:

```bash
node --test
```

## Release notes

### 2026-11-27

- First release: rename, reorder, and drop columns, live preview, CSV export, Simple Follow-up Tracker preset, sample file, and tests.

## License

Free and open-source under the [MIT License](LICENSE). You can use it for your own business, change it, and share it.
