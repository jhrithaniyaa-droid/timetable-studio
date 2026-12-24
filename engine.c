/* C entry point for the public web hosting adapter. */
#include "scheduler.c"
#define BUFSIZE 65536
/* Read a simple tab-delimited request from the website. All IDs are zero-based. */
static int readNumber(const char *s, int min, int max, int *out) {
    char *end;
    long n = strtol(s, &end, 10);
    if (!*s || *end || n < min || n > max) return 0;
    *out = (int)n; return 1;
}
static int setName(char *dest, const char *src) {
    if (!*src || strlen(src) >= NAME) return 0;
    strcpy(dest, src); return 1;
}
static int parseInput(char *body) {
    memset(&data, 0, sizeof data);
    char *line = body;
    while (line && *line) {
        char *next = strchr(line, '\n');
        if (next) *next++ = '\0';
        char *f[7]; int n = 0;
        char *p = line;
        while (p && n < 7) {
            f[n++] = p;
            p = strchr(p, '\t');
            if (p) *p++ = '\0';
        }
        if (p) return 0;
        if (n == 2 && !strcmp(f[0], "T") && data.nt < MAX_TEACHERS) {
            if (!setName(data.teachers[data.nt++].name, f[1])) return 0;
        } else if (n == 4 && !strcmp(f[0], "R") && data.nr < MAX_ROOMS) {
            Room *r = &data.rooms[data.nr++];
            if (!setName(r->name, f[1]) || !readNumber(f[2],1,500,&r->capacity) ||
                !readNumber(f[3],0,1,&r->lab)) return 0;
        } else if (n == 3 && !strcmp(f[0], "C") && data.nc < MAX_SECTIONS) {
            Section *c = &data.sections[data.nc++];
            if (!setName(c->name, f[1]) || !readNumber(f[2],1,500,&c->strength)) return 0;
        } else if (n == 6 && !strcmp(f[0], "S") && data.ns < MAX_SUBJECTS) {
            Subject *s = &data.subjects[data.ns++];
            if (!setName(s->name,f[1]) || !readNumber(f[2],0,data.nc-1,&s->section) ||
                !readNumber(f[3],0,data.nt-1,&s->teacher) || !readNumber(f[4],1,5,&s->sessions) ||
                !readNumber(f[5],1,2,&s->duration)) return 0;
            for(int i=0;i<data.ns-1;i++)
                if(data.subjects[i].section == s->section && !strcmp(data.subjects[i].name,s->name)) return 0;
        } else if (n == 5 && !strcmp(f[0], "B")) {
            int t,i,d,pd;
            if (!readNumber(f[1],0,2,&t) || !readNumber(f[2],0,(t==0?data.nt:t==1?data.nr:data.nc)-1,&i)
                || !readNumber(f[3],0,DAYS-1,&d) || !readNumber(f[4],0,PERIODS-1,&pd)) return 0;
            if(t==0) data.teachers[i].blocked[d][pd]=1;
            else if(t==1) data.rooms[i].blocked[d][pd]=1;
            else data.sections[i].blocked[d][pd]=1;
        } else return 0;
        line=next;
    }
    return validData(&data) && data.nt && data.nr && data.nc && data.ns;
}


int main(void) {
    char body[BUFSIZE + 1];
    size_t n = fread(body,1,BUFSIZE,stdin);
    if (!n || n >= BUFSIZE || memchr(body,0,n)) {
        puts("Invalid input size."); return 2;
    }
    body[n] = 0;
    if (!parseInput(body)) {
        puts("Invalid input. Check all records."); return 2;
    }
    clearGrids();
    if (!prepare()) {
        puts("ERROR\tInsufficient eligible rooms, availability or free periods for the required workload.");
        return 0;
    }
    visited=0; limitReached=0;
    if (!solve(0,data.subjects[order[0]].sessions,0) || !verify()) {
        puts(limitReached ? "ERROR\tSearch limit reached. Simplify the constraints and try again." :
              "ERROR\tNo feasible timetable. Review room capacity, teacher availability and subject workload.");
        return 0;
    }
    printf("OK\t%ld\n",visited);
    for(int c=0;c<data.nc;c++) for(int d=0;d<DAYS;d++) for(int p=0;p<PERIODS;p++)
        printf("%d\t%d\t%d\t%d\t%d\n",c,d,p,sectionGrid[c][d][p],allocatedRoom[c][d][p]);
    return 0;
}
