import type { ReactNode } from 'react';
import { CodeBlock } from 'fumadocs-ui/components/codeblock';

export function CodeFigure( { title, children }: { title?: string; children?: ReactNode } ) {
	return (
		<CodeBlock title={ title } allowCopy={ false } Actions={ ( props ) => <div { ...props }><button type="button" className="copy" data-copy hidden>Copy</button></div> }>
			{ children }
		</CodeBlock>
	);
}
