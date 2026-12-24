# Timetable Studio — Render deployment

The public deployment uses a small Python WSGI HTTP adapter and Gunicorn, while
all timetable calculations, constraints, sorting and backtracking are in C.
The Dockerfile compiles the C engine during deployment.

1. Extract this archive. Open the TimetableRender folder.
2. Create a GitHub repository, e.g. timetable-studio, public or private.
3. Upload the contents of TimetableRender (not the ZIP file itself) to the root
   of your repository. Commit your files. Dockerfile must be at the root.
4. Go to https://dashboard.render.com. Sign in and connect GitHub.
5. New > Web Service. Select your repository.
6. Name: timetable-studio (or a unique name); Language: Docker; Branch: main
   (or your repository's default branch); Root directory: blank;
   Instance type: Free, if available. Do not select a paid plan unintentionally.
7. Under Advanced, optional Health Check Path: /health. Click Deploy Web Service.
8. Once it is Live, copy the actual onrender.com URL shown in the dashboard.
9. Open the URL and click Load sample data > Generate timetable.

Free services can sleep and take time to wake up. Individual users' inputs stay
in their own browser storage; the app has no shared database or user accounts.
Use sample data rather than sensitive real student or faculty information.
This is a demonstration project, not a production scheduling service.

Local project: retain your separate existing TimetableWebsite folder and launcher.
