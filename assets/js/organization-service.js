import { getFirebaseErrorMessage as getCommonFirebaseErrorMessage } from "./firestore-utils.js";
import { createCrudService, withTimestamps } from "./service-factory.js";

export function normalizeOrganizationMember(id, data = {}) {
    return {
        id,
        name: data.name || "",
        role: data.role || "",
        department: data.department || "",
        team: data.team || "중앙감사위원회",
        order: Number(data.order || 0),
        status: data.status || "draft",
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null
    };
}

export function sortOrganizationMembers(members) {
    return [...members].sort((a, b) => {
        const teamRankCompare = getOrganizationTeamSortRank(a) - getOrganizationTeamSortRank(b);

        if (teamRankCompare !== 0) return teamRankCompare;

        const teamCompare = String(a.team || "").localeCompare(String(b.team || ""), "ko");

        if (teamCompare !== 0) return teamCompare;

        const orderCompare = Number(a.order || 0) - Number(b.order || 0);

        if (orderCompare !== 0) return orderCompare;

        return String(a.name || "").localeCompare(String(b.name || ""), "ko");
    });
}

export function isChairMember(member) {
    const role = normalizeText(member.role);
    const team = normalizeText(member.team);

    return (role.includes("위원장") && !role.includes("부위원장")) || team === "위원장";
}

export function isViceChairMember(member) {
    const role = normalizeText(member.role);
    const team = normalizeText(member.team);

    return role.includes("부위원장") || team === "부위원장";
}

// The current committee as the contributor page lists it: the chair, the vice
// chair, then the members in organization chart order. The roster is managed
// in one place (audit-app's 위원 관리) and shown on both pages.
export function toCommitteeContributors(members) {
    const rank = member => (isChairMember(member) ? 0 : isViceChairMember(member) ? 1 : 2);
    const roleLabels = ["Chairperson", "Vice", "Member"];

    return sortOrganizationMembers(members)
        .map((member, index) => ({ member, index }))
        .sort((a, b) => rank(a.member) - rank(b.member) || a.index - b.index)
        .map(({ member }) => ({
            id: member.id,
            role: roleLabels[rank(member)],
            name: member.name,
            dept: member.department
        }));
}

function buildOrganizationPayload(data, isCreate) {
    return withTimestamps({
        name: data.name || "",
        role: data.role || "",
        team: data.team || "중앙감사위원회",
        department: data.department || "",
        order: Number(data.order || 0),
        status: data.status || "draft"
    }, isCreate);
}

const organizationService = createCrudService({
    collectionName: "organizationMembers",
    normalize: normalizeOrganizationMember,
    sort: sortOrganizationMembers,
    buildPayload: buildOrganizationPayload
});

export const fetchPublishedOrganizationMembers = organizationService.fetchPublished;
export const fetchAllOrganizationMembers = organizationService.fetchAll;
export const createOrganizationMember = organizationService.create;
export const updateOrganizationMember = organizationService.update;
export const removeOrganizationMember = organizationService.remove;

function getOrganizationTeamSortRank(member) {
    if (isChairMember(member)) return 0;
    if (isViceChairMember(member)) return 10;

    const team = String(member.team || "");
    const auditTeam = team.match(/감사\s*(\d+)\s*팀/);

    if (auditTeam) return 100 + Number(auditTeam[1]);

    if (team.includes("위원단")) return 900;

    return 500;
}

function normalizeText(value) {
    return String(value || "").replace(/\s+/g, "");
}

export function getFirebaseOrganizationErrorMessage(error) {
    return getCommonFirebaseErrorMessage(error);
}
