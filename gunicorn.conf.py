"""Gunicorn settings used by Render's Procfile command."""
import os

bind = f"0.0.0.0:{os.environ.get('PORT', '5000')}"
workers = 2
