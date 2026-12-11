import { db } from "./firebase.js";
import { PUBLIC_QUERY_LIMIT, withFirestoreReadTimeout } from "./firestore-utils.js";
import {
    collection,
    doc,
    getDoc,
    getDocs,
    limit,
    query,
    where
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore-lite.js";

// Read access to one published collection. The site only reads: content is
// written from audit-app, and Firestore Rules let the public read published
// records only.
export function createReadService({
    collectionName,
    normalize,
    sort,
    publishedField = "status",
    publishedValue = "published"
}) {
    const ref = collection(db, collectionName);
    const sortItems = typeof sort === "function" ? sort : items => items;

    async function fetchPublished() {
        const publishedQuery = query(ref, where(publishedField, "==", publishedValue), limit(PUBLIC_QUERY_LIMIT));
        const snapshot = await withFirestoreReadTimeout(getDocs(publishedQuery));

        return sortItems(snapshot.docs.map(item => normalize(item.id, item.data())));
    }

    async function fetchOne(id) {
        const snapshot = await withFirestoreReadTimeout(getDoc(doc(db, collectionName, String(id))));

        if (!snapshot.exists()) return null;

        return normalize(snapshot.id, snapshot.data());
    }

    return { ref, fetchPublished, fetchOne };
}
