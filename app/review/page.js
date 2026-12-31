import Store from '../../components/Store'
export const metadata={title:'Leave a review | Julz Scents and Skin Oasis'}
const jump="document.getElementById('reviews')?.scrollIntoView({behavior:'instant',block:'start'})"
export default function Review(){return <><Store/><script dangerouslySetInnerHTML={{__html:jump}}/></>}
