/** "SS2" as it is; "Year2" as "Year 2"; "IGCSE1" as "IGCSE year 1". */
export const classLevelName = (classLevel: string) => classLevel.replace(/^Year(\d)$/, "Year $1").replace(/^IGCSE(\d)$/, "IGCSE year $1");

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
