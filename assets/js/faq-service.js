import { createReadService } from "./service-factory.js";

export function normalizeFaq(id, data = {}) {
    return {
        id,
        question: data.question || "",
        answerHtml: data.answerHtml || data.answer || "",
        status: data.status || "draft",
        order: Number(data.order || 0),
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
    };
}

export function sortFaqs(faqs) {
    return [...faqs].sort((a, b) => {
        if (a.order !== b.order) return a.order - b.order;

        const aTime = a.createdAt?.toDate?.()?.getTime?.() || 0;
        const bTime = b.createdAt?.toDate?.()?.getTime?.() || 0;

        return aTime - bTime;
    });
}

const faqService = createReadService({
    collectionName: "faqs",
    normalize: normalizeFaq,
    sort: sortFaqs
});

export const fetchPublishedFaqs = faqService.fetchPublished;
