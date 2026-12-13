import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";

// The archived SQLite rows contain absolute upload paths from the old PC.
// Resolve a copied file only after FastAPI has authorized the application.
export async function getArchivedCv(url, headers, applicationId) {
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return null;

  try {
    const options = { headers, redirect: "error", cache: "no-store" };
    const [detail, sections] = await Promise.all([
      fetch(new URL("/api/applications/" + applicationId, url), options),
      fetch(new URL("/api/cv/application-sections/" + applicationId, url), options),
    ]);
    if (!detail.ok || !sections.ok) return null;

    const { application } = await detail.json();
    const { cv_sections: cv } = await sections.json();
    if (!application?.cv_id || application.cv_id !== cv?.cv_id) return null;

    const archivedPath = cv.file_path?.replaceAll("\\", "/");
    if (!/\/smart_resume_analyzer_project\/backend\/data\/uploads\/[^/]+$/i.test(archivedPath || "")) {
      return null;
    }

    const uploads = await realpath(path.resolve("backend", "data", "uploads"));
    const file = await realpath(path.join(uploads, path.posix.basename(archivedPath)));
    if (path.dirname(file) !== uploads || !(await stat(file)).isFile()) return null;
    const filename = encodeURIComponent(application.cv_filename || "cv")
      .replace(/['()*]/g, (character) => "%" + character.charCodeAt(0).toString(16));
    return { filename, data: await readFile(file) };
  } catch {
    return null;
  }
}
