import {
    fetchPublishedDocuments,
    getFirebaseDocumentErrorMessage
} from "../document-service.js";
import { RULE_TEXTS } from "../data/rule-text.js";
import { formatDisplayDate } from "../date-utils.js";
import { escapeHtml } from "../text-utils.js";
import {
    hydrateDocumentDownloads,
    prepareDocumentDownloads,
    renderDownloadSlot
} from "./document-page.js";

const RULE_SLOTS = ["중앙감사 세칙", "감사 시행 별칙"];

document.addEventListener("DOMContentLoaded", async () => {
    const container = document.getElementById("rule-container");

    // The text needs no network, so it is on the page before the file list loads.
    initRuleText(document.getElementById("rule-text-container"));

    if (!container) return;

    container.innerHTML = `<div class="col-12 text-center text-muted py-5">세칙을 불러오는 중입니다.</div>`;

    try {
        const rules = await fetchPublishedDocuments({ type: "rule" });
        const items = prepareDocumentDownloads(selectRuleSlotItems(rules));

        renderRules(container, items);
        hydrateDocumentDownloads(container, items, renderRuleDownloadAction);
    } catch (error) {
        console.error("Rule documents load failed:", error);
        container.innerHTML = `<div class="col-12"><div class="alert alert-warning small">세칙을 불러오지 못했습니다. ${escapeHtml(getFirebaseDocumentErrorMessage(error))}</div></div>`;
    }
});

function selectRuleSlotItems(items) {
    return RULE_SLOTS
        .map(category => items.find(item => item.category === category))
        .filter(Boolean);
}

function renderRules(container, slotItems) {
    if (slotItems.length === 0) {
        container.innerHTML = `
            <div class="col-12 text-center py-5">
                <i class="bi bi-folder-x text-secondary" style="font-size: 3rem;"></i>
                <p class="mt-3 text-muted">등록된 세칙이 없습니다.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = slotItems.map(item => {
        const card = getRuleCardStyle(item);

        return `
            <div class="col-md-6 col-lg-5">
                <div class="card h-100 border-0 shadow-sm hover-shadow transition-card">
                    <div class="card-body p-5 text-center">
                        <div class="mb-4">
                            <i class="bi ${card.icon} ${card.iconColor}" style="font-size: 4rem;"></i>
                        </div>
                        <h3 class="fw-bold mb-2">${escapeHtml(item.title)}</h3>
                        <p class="text-muted mb-4">
                            ${escapeHtml(item.subtitle || item.category || "세칙")}<br>
                            <span class="badge bg-secondary mt-2">${escapeHtml(formatDisplayDate(item.date))}</span>
                        </p>
                        ${item.description ? `<p class="card-text text-secondary mb-5 small keep-all rule-description">${escapeHtml(item.description)}</p>` : ""}
                        ${RULE_TEXTS[item.category] ? `
                            <a href="#${ruleAnchor(item.category)}" class="btn btn-link w-100 mb-2 fw-bold text-decoration-none rule-read-link">
                                <i class="bi bi-book me-2"></i> 본문 바로 읽기
                            </a>` : ""}
                        ${renderDownloadSlot(item, renderRuleDownloadAction)}
                    </div>
                </div>
            </div>
        `;
    }).join("");
}

function getRuleCardStyle(item) {
    if (item.category === "감사 시행 별칙") {
        return {
            icon: "bi-book",
            iconColor: "text-dark",
            buttonClass: "btn-outline-dark"
        };
    }

    return {
        icon: "bi-file-earmark-pdf",
        iconColor: "text-primary",
        buttonClass: "btn-primary"
    };
}

function renderRuleDownloadAction(item) {
    if (item.downloadState === "pending") {
        return `
            <span class="btn btn-outline-secondary w-100 py-3 rounded-pill fw-bold disabled" aria-disabled="true" aria-busy="true">
                <span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span> 준비 중
            </span>
        `;
    }

    if (item.downloadState !== "ready") {
        return `
            <span class="btn btn-outline-secondary w-100 py-3 rounded-pill fw-bold disabled" aria-disabled="true">
                <i class="bi bi-exclamation-circle me-2"></i> 파일 이용 불가
            </span>
        `;
    }

    return `
        <a href="${escapeHtml(item.downloadUrl)}" class="btn ${getRuleCardStyle(item).buttonClass} w-100 py-3 rounded-pill fw-bold" download target="_blank" rel="noopener">
            <i class="bi bi-download me-2"></i> PDF 다운로드
        </a>
    `;
}

// ---- full text -------------------------------------------------------------
// The rules as text on the page (data/rule-text.js), one at a time: a pair of
// tabs, the revision history, a list of chapters to jump to, then the articles.
// The address ends in #세칙 or #별칙 so a link can point at either.

const RULE_ANCHORS = { "중앙감사 세칙": "세칙", "감사 시행 별칙": "별칙" };

function ruleAnchor(category) {
    return RULE_ANCHORS[category] ?? "rule-text";
}

function initRuleText(container) {
    if (!container) return;

    const categories = RULE_SLOTS.filter(category => RULE_TEXTS[category]);

    if (categories.length === 0) return;

    const fromHash = () => {
        const hash = decodeURIComponent(window.location.hash.slice(1));

        return categories.find(category => ruleAnchor(category) === hash) ?? null;
    };
    const show = (category, scroll) => {
        renderRuleText(container, categories, category);
        if (scroll) document.getElementById("rule-text")?.scrollIntoView({ block: "start" });
    };

    show(fromHash() ?? categories[0], fromHash() !== null);

    container.addEventListener("click", event => {
        const tab = event.target.closest("[data-rule-tab]");

        if (tab) show(tab.dataset.ruleTab, false);
    });
    window.addEventListener("hashchange", () => {
        const category = fromHash();

        if (category) show(category, true);
    });
}

function renderRuleText(container, categories, active) {
    const rule = RULE_TEXTS[active];
    const latest = rule.revisions[rule.revisions.length - 1];
    const chapters = rule.blocks.filter(block => block.type === "chapter");
    let chapterIndex = -1;

    container.innerHTML = `
        <div class="rule-tabs" role="tablist" aria-label="문서 선택">
            ${categories.map(category => `
                <button type="button" class="rule-tab${category === active ? " active" : ""}" role="tab"
                    aria-selected="${category === active}" data-rule-tab="${escapeHtml(category)}">${escapeHtml(category)}</button>
            `).join("")}
        </div>
        <article class="rule-text" id="${ruleAnchor(active)}">
            <header class="rule-text-header">
                <h2 class="rule-text-title">${escapeHtml(rule.title)}</h2>
                ${latest ? `<p class="rule-text-meta">${escapeHtml(latest.date)} ${escapeHtml(latest.scope)} · ${escapeHtml(latest.by)}</p>` : ""}
                <p class="rule-text-note">공식 원문은 위의 PDF입니다. 이 본문은 읽기 편하도록 그 내용을 그대로 옮긴 것입니다.</p>
            </header>
            <nav class="rule-toc" aria-label="장 목차">
                ${chapters.map((chapter, index) => `<a href="#rule-chapter-${index}" data-rule-jump="${index}">${escapeHtml(chapter.text)}</a>`).join("")}
            </nav>
            <details class="rule-revisions">
                <summary>개정 연혁 ${rule.revisions.length}건</summary>
                <table class="table table-sm mb-0">
                    <thead><tr><th scope="col">주체</th><th scope="col">일시</th><th scope="col">범위</th></tr></thead>
                    <tbody>
                        ${rule.revisions.map(row => `<tr><td>${escapeHtml(row.by)}</td><td class="text-nowrap">${escapeHtml(row.date)}</td><td>${escapeHtml(row.scope || "-")}</td></tr>`).join("")}
                    </tbody>
                </table>
            </details>
            <div class="rule-body">
                ${rule.blocks.map(block => {
                    if (block.type === "chapter") {
                        chapterIndex += 1;
                        return `<h3 class="rule-chapter" id="rule-chapter-${chapterIndex}">${escapeHtml(block.text)}</h3>`;
                    }
                    if (block.type === "article") return `<h4 class="rule-article">${escapeHtml(block.text)}</h4>`;
                    return `<p class="rule-${block.type}">${escapeHtml(block.text)}</p>`;
                }).join("")}
            </div>
        </article>
    `;

    // Chapter links scroll in place; the address keeps naming the document.
    container.querySelectorAll("[data-rule-jump]").forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();
            document.getElementById(`rule-chapter-${link.dataset.ruleJump}`)?.scrollIntoView({ block: "start" });
        });
    });
}
