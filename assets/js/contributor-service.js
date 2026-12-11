import { getFirebaseErrorMessage as getCommonFirebaseErrorMessage } from "./firestore-utils.js";
import { createReadService } from "./service-factory.js";

export function normalizeContributorSection(id, data = {}) {
    return {
        id,
        title: data.title || "",
        subtitle: data.subtitle || "",
        order: Number(data.order || 0),
        status: data.status || "draft",
        // "committee": the section lists the current committee, taken from the
        // organization chart's members instead of from contributor records.
        kind: data.kind || "",
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
    };
}

export function normalizeContributor(id, data = {}) {
    return {
        id,
        sectionId: data.sectionId || "",
        role: data.role || "",
        name: data.name || "",
        dept: data.dept || data.department || "",
        order: Number(data.order || 0),
        status: data.status || "draft",
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
    };
}

export function sortContributorSections(sections) {
    return [...sections].sort((a, b) => {
        const orderCompare = Number(a.order || 0) - Number(b.order || 0);

        if (orderCompare !== 0) return orderCompare;

        return String(a.title || "").localeCompare(String(b.title || ""), "ko");
    });
}

export function sortContributors(contributors) {
    return [...contributors].sort((a, b) => {
        const orderCompare = Number(a.order || 0) - Number(b.order || 0);

        if (orderCompare !== 0) return orderCompare;

        return String(a.name || "").localeCompare(String(b.name || ""), "ko");
    });
}

const sectionService = createReadService({
    collectionName: "contributorSections",
    normalize: normalizeContributorSection,
    sort: sortContributorSections
});

const contributorService = createReadService({
    collectionName: "contributors",
    normalize: normalizeContributor,
    sort: sortContributors
});

export const fetchPublishedContributorSections = sectionService.fetchPublished;

export const fetchPublishedContributors = contributorService.fetchPublished;

export function getFirebaseContributorErrorMessage(error) {
    return getCommonFirebaseErrorMessage(error);
}
