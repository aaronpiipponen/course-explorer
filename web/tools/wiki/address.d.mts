/** Type declarations for the documentation address grammar. */
/** The page-id pattern every configured documentation page identity matches. */
export declare const PAGE_ID_PATTERN: RegExp;

/** Return the address of one documentation page and, when given, one decoded heading of it. */
export declare function docsAddress(pageId: string, heading?: string): string;

/** Return the page identity a pathname addresses, or `null` for every other path. */
export declare function docsPageAt(pathname: string): string | null;

/** Return the title one documentation page gives the document. */
export declare function docsTitle(page: { id: string; title: string }): string;
