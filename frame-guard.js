// Stops AAT being shown inside another site's frame (clickjacking). GitHub Pages can't send the
// X-Frame-Options header, so the page checks for itself and breaks out.
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.style.display = "none"; } }
