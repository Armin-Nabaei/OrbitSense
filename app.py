"""Serve the OrbitSense explorer independently of the portfolio."""
from flask import Flask, render_template

app = Flask(__name__)


@app.get("/")
@app.get("/orbitsense.html")
def orbitsense_page():
    return render_template("orbitsense.html")


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8057, debug=False)
