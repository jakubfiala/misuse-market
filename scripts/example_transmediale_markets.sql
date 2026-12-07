-- Example markets inspired by the transmediale 2027 programme (RFC 40)
-- Source: https://transmediale.de/en/2027 (programme details as announced in autumn 2026)
-- Load with: ./scripts/populate_markets.sh example_transmediale_markets.sql
-- Creates a "transmediale" tag and assigns it to every market in this file.

INSERT INTO market_tags (slug, display_name, description, color_key, sort_order, is_active, created_by, created_at, updated_at)
SELECT 'transmediale', 'transmediale 2027', 'Markets about the transmediale RFC 40 festival, Berlin, January 2027.', 'violet', 10, true, 'admin', NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM market_tags WHERE slug = 'transmediale');

WITH new_markets AS (
INSERT INTO markets (
    question_title,
    description,
    outcome_type,
    resolution_date_time,
    final_resolution_date_time,
    utc_offset,
    is_resolved,
    resolution_result,
    initial_probability,
    yes_label,
    no_label,
    creator_username,
    created_at,
    updated_at
) VALUES
(
    'Will transmediale publish the full RFC 40 festival programme before 1 December 2026?',
    'transmediale said a more detailed overview of the 2027 festival programme would be announced in November 2026. Resolves YES if a programme with dated sessions (not just keynote headliners) is published on transmediale.de before 1 December 2026, 00:00 CET.',
    'BINARY', '2026-11-30 22:59:59', '2026-12-03 22:59:59', 1, false, null, 0.72,
    'PUBLISHED', 'LATE', 'admin', NOW(), NOW()
),
(
    'Will Hito Steyerl appear in person at the AI labour keynote conversation?',
    'Hito Steyerl is announced for a keynote conversation with Marek Poliks and Roberto Alonso Trillo on automation and AI labour during the festival days (29-31 January 2027). Resolves YES if she takes part physically on stage in Berlin. A video call or pre-recorded contribution resolves NO. Cancellation of the session resolves NO.',
    'BINARY', '2027-01-31 22:59:59', '2027-02-07 22:59:59', 1, false, null, 0.81,
    'IN PERSON', 'REMOTE / ABSENT', 'admin', NOW(), NOW()
),
(
    'Will transmediale secure replacement federal funding for the lost bpb support before the festival opens?',
    'The Bundeszentrale für politische Bildung ended its support for transmediale after more than 20 years; together with an earlier Medienboard cut, the festival lost roughly EUR 120,000. Resolves YES if, before the opening on 28 January 2027, transmediale publicly announces a new federal-level funder or an equivalent federal grant covering the gap.',
    'BINARY', '2027-01-28 17:59:59', '2027-02-04 22:59:59', 1, false, null, 0.18,
    'FUNDED', 'NOT FUNDED', 'admin', NOW(), NOW()
),
(
    'Will the "fragile currents" exhibition be extended beyond 7 March 2027?',
    'The exhibition fragile currents, curated by Antonina Stebur, runs 28 January - 7 March 2027 at Akademie der Künste, Hanseatenweg. Resolves YES if the exhibition is officially open to the public on any day after 7 March 2027.',
    'BINARY', '2027-03-08 22:59:59', '2027-03-15 22:59:59', 1, false, null, 0.12,
    'EXTENDED', 'CLOSES ON TIME', 'admin', NOW(), NOW()
),
(
    'Will the final fragile currents artist list include more than sixteen artists and collectives?',
    'The exhibition was announced as bringing together sixteen artists and collectives. Resolves YES if the artist list published on transmediale.de at the exhibition opening (27 January 2027) names seventeen or more artists/collectives.',
    'BINARY', '2027-01-28 22:59:59', '2027-02-04 22:59:59', 1, false, null, 0.27,
    '17 OR MORE', '16 OR FEWER', 'admin', NOW(), NOW()
),
(
    'Will a festival session be interrupted by a power or network outage?',
    'Fitting for a festival about infrastructural breakdown: resolves YES if transmediale, a speaker, or credible press/social media reports that any programme session during 28-31 January 2027 was paused or cut short because of a power, internet or streaming infrastructure failure. Planned or performative "outages" that are part of an artwork do not count.',
    'BINARY', '2027-01-31 22:59:59', '2027-02-14 22:59:59', 1, false, null, 0.33,
    'OUTAGE', 'NO OUTAGE', 'admin', NOW(), NOW()
),
(
    'Will the Playful Misuse Lab present a public outcome in the festival programme?',
    'Playful Misuse (of everyday software) Lab is one of the Lattice Labs working groups meeting since July 2026. Resolves YES if the official festival programme (28-31 January 2027) lists a talk, workshop, performance, installation or publication credited to the Playful Misuse Lab.',
    'BINARY', '2027-01-31 22:59:59', '2027-02-07 22:59:59', 1, false, null, 0.76,
    'PRESENTS', 'NO SHOW', 'admin', NOW(), NOW()
),
(
    'Will Tianzhuo Chen''s "Death by Sun" get an additional performance date at HAU?',
    'Death by Sun, co-produced with transmediale, is announced for 28 January 2027 at 19:00 at HAU. Resolves YES if a second public performance of the work is scheduled in Berlin between 27 January and 7 March 2027.',
    'BINARY', '2027-03-07 22:59:59', '2027-03-14 22:59:59', 1, false, null, 0.22,
    'EXTRA DATE', 'ONE NIGHT ONLY', 'admin', NOW(), NOW()
),
(
    'Will all three keynote conversations be livestreamed?',
    'The festival days open with keynote conversations: Lisa Parks & Ryan Bishop (spaceports), Primavera De Filippi & Nick Srnicek (platforms and governance), and Marek Poliks, Roberto Alonso Trillo & Hito Steyerl (automation and AI labour). Resolves YES if all three are streamed live to the public online.',
    'BINARY', '2027-01-31 22:59:59', '2027-02-07 22:59:59', 1, false, null, 0.58,
    'ALL STREAMED', 'NOT ALL', 'admin', NOW(), NOW()
),
(
    'Will transmediale publish "RFC 40" as a plain-text, RFC-style document?',
    'The 40th edition is framed through the ARPANET Request for Comments series, with an RFC titled "more comments on the forthcoming protocol". Resolves YES if, by 31 January 2027, transmediale publishes it as a plain-text document following RFC conventions (numbered sections, fixed-width text, header block).',
    'BINARY', '2027-01-31 22:59:59', '2027-02-07 22:59:59', 1, false, null, 0.41,
    'PLAIN TEXT', 'NO RFC', 'admin', NOW(), NOW()
),
(
    'Will transmediale and CTM 2027 co-present at least one event?',
    'CTM Festival 2027 (Process...ing) runs 22-31 January 2027, overlapping with transmediale. Resolves YES if at least one event in either festival''s official programme is listed as co-presented by both transmediale and CTM.',
    'BINARY', '2027-01-31 22:59:59', '2027-02-07 22:59:59', 1, false, null, 0.64,
    'JOINT EVENT', 'SEPARATE', 'admin', NOW(), NOW()
),
(
    'Will transmediale announce dates for a 2028 edition before the 2027 festival ends?',
    'Resolves YES if, before 31 January 2027 23:59 CET, transmediale publicly announces dates (at least the month) for a 2028 festival edition.',
    'BINARY', '2027-01-31 22:59:59', '2027-02-07 22:59:59', 1, false, null, 0.29,
    'ANNOUNCED', 'NOT YET', 'admin', NOW(), NOW()
)
RETURNING id
)
INSERT INTO market_tag_assignments (market_id, tag_id, assigned_by, source, created_at, updated_at)
SELECT new_markets.id, market_tags.id, 'admin', 'admin_adjust', NOW(), NOW()
FROM new_markets, market_tags
WHERE market_tags.slug = 'transmediale';
