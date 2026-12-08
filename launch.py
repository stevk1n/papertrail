"""Start the local Papertrail server and open it once it is ready."""
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import webbrowser


def listening(port):
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=0.3):
            return True
    except OSError:
        return False


def main():
    if sys.version_info < (3, 10):
        print("Papertrail requires Python 3.10 or newer.")
        return 1

    root = Path(__file__).resolve().parent
    server = root / "standalone" / "server.py"
    if not server.is_file():
        print("Papertrail files are missing. Extract the entire ZIP first.")
        return 1

    try:
        port = int(os.environ.get("PORT", "3000"))
        if not 1 <= port <= 65535:
            raise ValueError
    except ValueError:
        print("PORT must be a number between 1 and 65535.")
        return 1

    if listening(port):
        print(f"Port {port} is already in use. Close the other server first.")
        return 1

    url = f"http://localhost:{port}"
    print("Starting Papertrail...", flush=True)
    try:
        process = subprocess.Popen([sys.executable, str(server)], cwd=root)
    except OSError as exc:
        print(f"Could not start Papertrail: {exc}")
        return 1

    try:
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            if process.poll() is not None:
                print("Papertrail stopped before it was ready.")
                return 1
            if listening(port) and process.poll() is None:
                print(f"Papertrail is running at {url}")
                print("Keep this window open. Press Ctrl+C to stop.", flush=True)
                try:
                    if not webbrowser.open(url):
                        print(f"Open {url} manually.")
                except Exception:
                    print(f"Open {url} manually.")
                return process.wait()
            time.sleep(0.2)
        print("Papertrail did not start within 20 seconds.")
        return 1
    except KeyboardInterrupt:
        return 0
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


if __name__ == "__main__":
    sys.exit(main())
