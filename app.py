# Root-level delegation for local development
# This ensures that running `python app.py` still starts the server on port 5000.

import os
from api.index import app

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("FLASK_DEBUG", "").lower() == "true"
    app.run(host='0.0.0.0', port=port, debug=debug)
