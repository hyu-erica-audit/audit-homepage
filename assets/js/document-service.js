import { db } from "./firebase.js";
import { storage } from "./storage-client.js";
import { getYearFromDate } from "./date-utils.js";
import {
    getFirebaseStoragePathFromDownloadUrl,
    isDocumentStoragePathForId,
    isSafeFirebaseDownloadUrl
} from "./document-file-utils.js";
import {
    getFirebaseErrorMessage as getCommonFirebaseErrorMessage,
    PUBLIC_QUERY_LIMIT,
    withFirestoreReadTimeout
} from "./firestore-utils.js";
import {
    collection,
    getDocs,
    limit,
    query,
    where
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore-lite.js";
import {
    getDownloadURL,
    ref
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-storage.js";

const documentsRef = collection(db, "documents");
const storageBucket = storage.app?.options?.storageBucket;

export function normalizeDocument(id, data = {}) {
    return {
        id,
        type: data.type || "report",
        title: data.title || "",
        subtitle: data.subtitle || "",
        description: data.description || "",
        icon: data.icon || "",
        date: data.date || "",
        year: Number(data.year || getYearFromDate(data.date) || new Date().getFullYear()),
        category: data.category || "",
        status: data.status || "draft",
        isImportant: Boolean(data.isImportant),
        fileName: data.fileName || "",
        filePath: data.filePath || "",
        fileSize: Number(data.fileSize || 0),
        contentType: data.contentType || "",
        downloadUrl: data.downloadUrl || "",
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
    };
}

export function sortDocuments(documents) {
    return [...documents].sort((a, b) => {
        const dateCompare = parseDocumentDate(b.date) - parseDocumentDate(a.date);

        if (dateCompare !== 0) return dateCompare;

        return String(a.title || "").localeCompare(String(b.title || ""), "ko");
    });
}

export async function fetchPublishedDocuments({ type, year } = {}) {
    // 등호(==) 조건만 사용하므로 복합 인덱스 없이 서버에서 type을 필터링할 수 있다.
    const constraints = [where("status", "==", "published")];

    if (type) {
        constraints.push(where("type", "==", type));
    }

    constraints.push(limit(PUBLIC_QUERY_LIMIT));

    const snapshot = await withFirestoreReadTimeout(getDocs(query(documentsRef, ...constraints)));
    const documents = snapshot.docs
        .map(item => normalizeDocument(item.id, item.data()))
        .filter(item => !year || item.year === Number(year));

    return sortDocuments(documents);
}

// Returns the download URL already stored on the document when it is a safe
// URL for this bucket and this document's own Storage folder; otherwise "".
// It is synchronous so that lists can render before any Storage request.
export function getStoredDocumentDownloadUrl(documentItem) {
    const downloadUrl = documentItem?.downloadUrl;
    const tokenPath = getFirebaseStoragePathFromDownloadUrl(downloadUrl, storageBucket);

    if (isSafeFirebaseDownloadUrl(downloadUrl, storageBucket) && isDocumentStoragePathForId(tokenPath, documentItem.id)) {
        return downloadUrl;
    }

    return "";
}

export async function resolveDocumentDownloadUrl(documentItem) {
    const storedDownloadUrl = getStoredDocumentDownloadUrl(documentItem);

    if (storedDownloadUrl) return storedDownloadUrl;

    if (!isDocumentStoragePathForId(documentItem.filePath, documentItem.id)) return "";

    const downloadUrl = await getDownloadURL(ref(storage, documentItem.filePath));

    return isSafeFirebaseDownloadUrl(downloadUrl, storageBucket) ? downloadUrl : "";
}

export function getFirebaseDocumentErrorMessage(error) {
    return getCommonFirebaseErrorMessage(error, {
        rulesName: "Firestore Rules와 Storage Rules"
    });
}

function parseDocumentDate(value) {
    const parts = String(value || "").match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);

    if (!parts) return 0;

    return new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])).getTime();
}
