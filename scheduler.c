/* C DSA scheduling engine: structures, arrays, insertion sort and backtracking. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#define DAYS 5
#define PERIODS 6
#define MAX_TEACHERS 20
#define MAX_ROOMS 15
#define MAX_SECTIONS 10
#define MAX_SUBJECTS 60
#define NAME 32
#define SEARCH_LIMIT 500000L

typedef struct {
    char name[NAME];
    int blocked[DAYS][PERIODS];
} Teacher;

typedef struct {
    char name[NAME];
    int capacity, lab;
    int blocked[DAYS][PERIODS];
} Room;

typedef struct {
    char name[NAME];
    int strength;
    int blocked[DAYS][PERIODS];
} Section;

typedef struct {
    char name[NAME];
    int section, teacher, sessions, duration;
} Subject;

/* Subject IDs in the grids are zero-based; -1 means FREE. */
typedef struct {
    Teacher teachers[MAX_TEACHERS];
    Room rooms[MAX_ROOMS];
    Section sections[MAX_SECTIONS];
    Subject subjects[MAX_SUBJECTS];
    int nt, nr, nc, ns;
} Data;

static Data data;
static int sectionGrid[MAX_SECTIONS][DAYS][PERIODS];
static int teacherGrid[MAX_TEACHERS][DAYS][PERIODS];
static int roomGrid[MAX_ROOMS][DAYS][PERIODS];
static int allocatedRoom[MAX_SECTIONS][DAYS][PERIODS];
static int order[MAX_SUBJECTS];
static long visited;
static int limitReached;

static void clearGrids(void) {
    for (int d = 0; d < DAYS; d++)
        for (int p = 0; p < PERIODS; p++) {
            for (int c = 0; c < MAX_SECTIONS; c++)
                sectionGrid[c][d][p] = allocatedRoom[c][d][p] = -1;
            for (int t = 0; t < MAX_TEACHERS; t++) teacherGrid[t][d][p] = -1;
            for (int r = 0; r < MAX_ROOMS; r++) roomGrid[r][d][p] = -1;
        }
}

static int roomSuitable(const Subject *s, int r) {
    return data.rooms[r].lab == (s->duration == 2) &&
           data.rooms[r].capacity >= data.sections[s->section].strength;
}

/* Check all constraints before attempting to place a session. */
static int canPlace(int id, int d, int p, int r) {
    Subject *s = &data.subjects[id];
    if (!roomSuitable(s, r) || p + s->duration > PERIODS) return 0;
    /* No lab can cross the lunch break between periods 3 and 4. */
    if (p < 3 && p + s->duration > 3) return 0;

    /* At most one session of the same subject on any day. */
    for (int k = 0; k < PERIODS; k++)
        if (sectionGrid[s->section][d][k] == id) return 0;

    for (int k = p; k < p + s->duration; k++) {
        if (sectionGrid[s->section][d][k] != -1 ||
            teacherGrid[s->teacher][d][k] != -1 ||
            roomGrid[r][d][k] != -1 ||
            data.sections[s->section].blocked[d][k] ||
            data.teachers[s->teacher].blocked[d][k] ||
            data.rooms[r].blocked[d][k]) return 0;
    }
    return 1;
}

/* Place a session, or undo it during backtracking. */
static void place(int id, int d, int p, int r, int put) {
    Subject *s = &data.subjects[id];
    for (int k = p; k < p + s->duration; k++) {
        sectionGrid[s->section][d][k] = put ? id : -1;
        teacherGrid[s->teacher][d][k] = put ? id : -1;
        roomGrid[r][d][k] = put ? id : -1;
        allocatedRoom[s->section][d][k] = put ? r : -1;
    }
}

/*
 * idx: current subject in the scheduling order
 * remaining: sessions still needed for that subject
 * start: next candidate slot (period-major order)
 * Requiring increasing slots avoids permutations of identical sessions.
 */
static int solve(int idx, int remaining, int start) {
    if (idx == data.ns) return 1;
    if (++visited > SEARCH_LIMIT) { limitReached = 1; return 0; }
    if (remaining == 0) {
        if (idx + 1 == data.ns) return 1;
        return solve(idx + 1, data.subjects[order[idx + 1]].sessions, 0);
    }

    int id = order[idx];
    for (int slot = start; slot < DAYS * PERIODS; slot++) {
        int d = slot % DAYS;
        int p = slot / DAYS;
        for (int r = 0; r < data.nr; r++) {
            if (canPlace(id, d, p, r)) {
                place(id, d, p, r, 1);
                if (solve(idx, remaining - 1, slot + 1)) return 1;
                place(id, d, p, r, 0);
                if (limitReached) return 0;
            }
        }
    }
    return 0;
}

static int freePeriods(int blocked[DAYS][PERIODS]) {
    int count = 0;
    for (int d = 0; d < DAYS; d++)
        for (int p = 0; p < PERIODS; p++) if (!blocked[d][p]) count++;
    return count;
}

/* Check simple impossibilities and schedule constrained subjects first. */
static int prepare(void) {
    int teacherLoad[MAX_TEACHERS] = {0}, sectionLoad[MAX_SECTIONS] = {0};
    int priority[MAX_SUBJECTS];
    for (int i = 0; i < data.ns; i++) {
        Subject *s = &data.subjects[i];
        int options = 0, availableDays = 0;
        teacherLoad[s->teacher] += s->sessions * s->duration;
        sectionLoad[s->section] += s->sessions * s->duration;
        for (int d = 0; d < DAYS; d++) {
            int possible = 0;
            for (int p = 0; p < PERIODS; p++)
                for (int r = 0; r < data.nr; r++)
                    if (canPlace(i, d, p, r)) { options++; possible = 1; }
            availableDays += possible;
        }
        if (availableDays < s->sessions) {
            fprintf(stderr, "Cannot schedule %s (%s): only %d feasible days, need %d.\n",
                   s->name, data.sections[s->section].name, availableDays, s->sessions);
            return 0;
        }
        priority[i] = options / s->sessions;
        order[i] = i;
    }
    for (int t = 0; t < data.nt; t++)
        if (teacherLoad[t] > freePeriods(data.teachers[t].blocked)) {
            fprintf(stderr, "Teacher workload too high: %s\n", data.teachers[t].name);
            return 0;
        }
    for (int c = 0; c < data.nc; c++)
        if (sectionLoad[c] > freePeriods(data.sections[c].blocked)) {
            fprintf(stderr, "Section workload too high: %s\n", data.sections[c].name);
            return 0;
        }

    /* Insertion sort: fewest placement options per required session first. */
    for (int i = 1; i < data.ns; i++) {
        int key = order[i], j = i - 1;
        while (j >= 0 && priority[order[j]] > priority[key]) {
            order[j + 1] = order[j];
            j--;
        }
        order[j + 1] = key;
    }
    return 1;
}

/* Verify the generated timetable's resource, load and lab constraints. */
static int verify(void) {
    int count[MAX_SUBJECTS] = {0};
    for (int c = 0; c < data.nc; c++)
        for (int d = 0; d < DAYS; d++) {
            int daily[MAX_SUBJECTS] = {0};
            for (int p = 0; p < PERIODS;) {
                int id = sectionGrid[c][d][p];
                if (id == -1) { p++; continue; }
                if (id < 0 || id >= data.ns) return 0;
                Subject *s = &data.subjects[id];
                int r = allocatedRoom[c][d][p];
                if (s->section != c || r < 0 || r >= data.nr ||
                    !roomSuitable(s, r) || ++daily[id] > 1 ||
                    p + s->duration > PERIODS ||
                    (p < 3 && p + s->duration > 3)) return 0;
                for (int k = p; k < p + s->duration; k++)
                    if (sectionGrid[c][d][k] != id ||
                        teacherGrid[s->teacher][d][k] != id ||
                        roomGrid[r][d][k] != id ||
                        allocatedRoom[c][d][k] != r ||
                        data.sections[c].blocked[d][k] ||
                        data.teachers[s->teacher].blocked[d][k] ||
                        data.rooms[r].blocked[d][k]) return 0;
                count[id]++;
                p += s->duration;
            }
        }
    for (int i = 0; i < data.ns; i++)
        if (count[i] != data.subjects[i].sessions) return 0;
    return 1;
}

static int validName(const char name[NAME]) {
    return memchr(name, '\0', NAME) != NULL && name[0] != '\0';
}

static int validBlocked(int blocked[DAYS][PERIODS]) {
    for (int d = 0; d < DAYS; d++)
        for (int p = 0; p < PERIODS; p++)
            if (blocked[d][p] != 0 && blocked[d][p] != 1) return 0;
    return 1;
}

static int validData(Data *x) {
    if (x->nt < 0 || x->nt > MAX_TEACHERS ||
        x->nr < 0 || x->nr > MAX_ROOMS ||
        x->nc < 0 || x->nc > MAX_SECTIONS ||
        x->ns < 0 || x->ns > MAX_SUBJECTS) return 0;
    for (int i = 0; i < x->nt; i++)
        if (!validName(x->teachers[i].name) || !validBlocked(x->teachers[i].blocked)) return 0;
    for (int i = 0; i < x->nr; i++)
        if (!validName(x->rooms[i].name) || x->rooms[i].capacity < 1 ||
            x->rooms[i].capacity > 500 || (x->rooms[i].lab != 0 && x->rooms[i].lab != 1) ||
            !validBlocked(x->rooms[i].blocked)) return 0;
    for (int i = 0; i < x->nc; i++)
        if (!validName(x->sections[i].name) || x->sections[i].strength < 1 ||
            x->sections[i].strength > 500 || !validBlocked(x->sections[i].blocked)) return 0;
    for (int i = 0; i < x->ns; i++) {
        Subject *s = &x->subjects[i];
        if (!validName(s->name) || s->section < 0 || s->section >= x->nc ||
            s->teacher < 0 || s->teacher >= x->nt || s->sessions < 1 || s->sessions > DAYS ||
            (s->duration != 1 && s->duration != 2)) return 0;
    }
    return 1;
}

