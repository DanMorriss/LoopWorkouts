/** "You're all set", by name if there is one. */
export function allSet(name: string): string {
    return name ? `You're all set, ${name}` : "You're all set";
}

/** What Today says once the setup's answered to the end. */
export function allSetText(name: string): string {
    return `${allSet(name)}. Change any of it on You, under Profile.`;
}
