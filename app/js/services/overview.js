export async function getOverview(repos) {
    const [totalCards, totalCollections] = await Promise.all([repos.cards.countActive(), repos.collections.countActive()]);
    return { totalCards, totalCollections };
}
