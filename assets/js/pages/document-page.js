import {
    fetchPublishedDocuments,
    getFirebaseDocumentErrorMessage,
    getStoredDocumentDownloadUrl,
    resolveDocumentDownloadUrl
} from "../document-service.js";
import { formatDisplayDate } from "../date-utils.js";
import { getFileIconClass } from "../file-icons.js";
import { escapeHtml } from "../text-utils.js";

const DOWNLOAD_URL_CACHE_PREFIX = "hyuAuditDownloadUrl:";

export async function renderDocumentPage({ type, year, containerId = "document-container", emptyId = "document-empty" }) {
    const container = document.getElementById(containerId);
    const empty = document.getElementById(emptyId);

    if (!container) return;

    container.innerHTML = `<div class="col-12 text-center text-muted py-5">문서를 불러오는 중입니다.</div>`;
    empty?.classList.add("d-none");

    try {
        const items = prepareDocumentDownloads(await fetchPublishedDocuments({ type, year }));

        renderDocumentCards(container, empty, items);
        hydrateDocumentDownloads(container, items, renderDocumentDownloadAction);
    } catch (error) {
        console.error("Document page load failed:", error);
        renderDocumentCards(container, empty, []);
        showInlineMessage(container, `Firebase 문서를 불러오지 못했습니다. ${getFirebaseDocumentErrorMessage(error)}`);
    }
}

function renderDocumentCards(container, empty, items) {
    if (items.length === 0) {
        container.innerHTML = "";
        empty?.classList.remove("d-none");
        return;
    }

    empty?.classList.add("d-none");
    container.innerHTML = items.map(item => {
        const badgeClass = item.isImportant ? "bg-danger" : "bg-light text-dark border";

        return `
            <div class="col-12 mb-3">
                <div class="card border-0 shadow-sm transition-card">
                    <div class="card-body p-4">
                        <div class="row align-items-center">
                            <div class="col-md-2 text-center border-end-md">
                                <div class="text-primary fw-bold">${escapeHtml(formatDisplayDate(item.date))}</div>
                                <span class="badge ${badgeClass} mt-1">
                                    ${escapeHtml(item.category || "문서")}
                                </span>
                            </div>
                            <div class="col-md-7 py-2 py-md-0">
                                <h5 class="fw-bold mb-1 ms-md-3">${escapeHtml(item.title)}</h5>
                                <p class="text-muted small mb-0 ms-md-3">${escapeHtml(item.fileName || "")}</p>
                            </div>
                            <div class="col-md-3 text-md-end">
                                ${renderDownloadSlot(item, renderDocumentDownloadAction)}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join("");
}

function showInlineMessage(container, text) {
    container.insertAdjacentHTML("afterbegin", `
        <div class="col-12">
            <div class="alert alert-warning small">${escapeHtml(text)}</div>
        </div>
    `);
}

// Lists render as soon as Firestore answers. A document whose download URL is
// not stored on the record starts as "pending" and is filled in afterwards by
// hydrateDocumentDownloads, so slow Storage lookups never block the list.
export function prepareDocumentDownloads(documents) {
    return documents.map(item => {
        const downloadUrl = getStoredDocumentDownloadUrl(item) || readCachedDownloadUrl(item);

        return { ...item, downloadUrl, downloadState: downloadUrl ? "ready" : "pending" };
    });
}

export function renderDownloadSlot(item, renderAction) {
    return `<div data-download-slot="${escapeHtml(item.id)}">${renderAction(item)}</div>`;
}

export function hydrateDocumentDownloads(container, items, renderAction) {
    const slots = new Map(
        Array.from(container.querySelectorAll("[data-download-slot]"), slot => [slot.dataset.downloadSlot, slot])
    );

    return Promise.all(items.filter(item => item.downloadState === "pending").map(async item => {
        let downloadUrl = "";

        try {
            downloadUrl = await resolveDocumentDownloadUrl(item);
        } catch (error) {
            console.error("Document download URL resolution failed:", item.id, error);
        }

        if (downloadUrl) writeCachedDownloadUrl(item, downloadUrl);

        const slot = slots.get(String(item.id));

        if (slot?.isConnected) {
            slot.innerHTML = renderAction({
                ...item,
                downloadUrl,
                downloadState: downloadUrl ? "ready" : "unavailable"
            });
        }
    }));
}

// The cache only skips repeat Storage lookups within one browser session. A
// cached value is re-validated against the document before it is used.
function readCachedDownloadUrl(item) {
    if (!item.filePath) return "";

    try {
        const cached = globalThis.sessionStorage?.getItem(DOWNLOAD_URL_CACHE_PREFIX + item.filePath) || "";

        return getStoredDocumentDownloadUrl({ id: item.id, downloadUrl: cached });
    } catch {
        return "";
    }
}

function writeCachedDownloadUrl(item, downloadUrl) {
    if (!item.filePath) return;

    try {
        globalThis.sessionStorage?.setItem(DOWNLOAD_URL_CACHE_PREFIX + item.filePath, downloadUrl);
    } catch {
        // Storage may be unavailable (private mode, quota); the lookup simply repeats.
    }
}

function renderDocumentDownloadAction(item) {
    if (item.downloadState === "pending") {
        return `
            <span class="btn btn-outline-secondary rounded-pill px-4 fw-bold w-100 disabled" aria-disabled="true" aria-busy="true">
                <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> 준비 중
            </span>
        `;
    }

    if (item.downloadState !== "ready") {
        return `
            <span class="btn btn-secondary rounded-pill px-4 fw-bold w-100 disabled" aria-disabled="true">
                <i class="bi bi-exclamation-circle me-1"></i> 파일 이용 불가
            </span>
        `;
    }

    return `
        <a href="${escapeHtml(item.downloadUrl)}" class="btn btn-primary rounded-pill px-4 fw-bold w-100" download target="_blank" rel="noopener">
            <i class="bi ${getFileIconClass(item)} me-1"></i> 다운로드
        </a>
    `;
}
