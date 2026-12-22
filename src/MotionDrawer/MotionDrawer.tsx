import {usePresence} from 'motion/react';
import {useAnimate} from 'motion/react-mini';
import {ReactNode, useEffect, useLayoutEffect, useRef} from 'react';


/**
 * 在 client 用 useLayoutEffect，SSR 退回 useEffect 以免警告。
 * 動畫必須在瀏覽器繪製之前啟動，否則會先以最終樣子畫出一格，看起來會閃一下。
 */
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** 每一則之間的距離 */
const GAP = '10px';

/** 進場: 帶一點回彈的曲線，近似原本的 spring */
const enterOptions = {duration: .4, ease: [.22, 1.2, .36, 1] as [number, number, number, number]};

/** 離場: 比進場快，按下後立刻有反應 */
const exitOptions = {duration: .18, ease: 'easeOut' as const};


interface IProps {
    children: ReactNode
}


/**
 * 是否不播放動畫
 * - 環境不支援 Web Animations API (例如測試環境)
 * - 使用者開啟「減少動態效果」
 */
const checkIsSkipMotion = (el: Element): boolean => {
    if(typeof el.animate !== 'function') return true;
    return typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};


/**
 * 開啟動畫抽屜
 *
 * 離場後才移除節點由 AnimatePresence + usePresence 處理 (需放在 AnimatePresence 內)，
 * 動畫由 motion mini (Web Animations API) 播放。
 * 高度跟著展開、收合，其他則會順著移動，不需要 layout 動畫。
 *
 * @param children
 */
const MotionDrawer = ({
    children,
}: IProps) => {
    const [isPresent, safeToRemove] = usePresence();
    const [scope, animate] = useAnimate<HTMLDivElement>();

    // 動畫結束時用來確認狀態是否已經改變 (進場途中就離場)
    const isPresentRef = useRef(isPresent);
    isPresentRef.current = isPresent;

    useIsomorphicLayoutEffect(() => {
        const el = scope.current;

        // 離場完成，讓 AnimatePresence 移除節點
        const remove = () => {
            if(!isPresentRef.current) safeToRemove?.();
        };

        if(!el || checkIsSkipMotion(el)){
            // 不能在 effect 裡同步呼叫: 子層的 effect 比 AnimatePresence 早執行，它還沒登記離場，呼叫會被忽略、節點永遠留著
            if(!isPresent) Promise.resolve().then(remove);
            return;
        }

        // Web Animations API 不能以 auto 做動畫，用量到的高度；量不到時 (容器還沒放上頁面) 不做高度的動畫，否則播完會跳一下
        const height = el.offsetHeight > 0 ? `${el.offsetHeight}px` : null;

        if(isPresent){
            animate(el, {
                ...(height ? {height: ['0px', height]} : {}),
                marginTop: ['0px', GAP],
                opacity: [0, 1],
                transform: ['scale(.8)', 'scale(1)'],
            }, enterOptions)
                .then(() => {
                    // 進場後還給內容決定高度 (內容之後可能換行、改變)
                    if(isPresentRef.current) el.style.height = '';
                }, () => undefined);
            return;
        }

        // 播完才移除；動畫被中斷時也要移除，避免節點殘留
        animate(el, {
            ...(height ? {height: [height, '0px']} : {}),
            marginTop: '0px',
            opacity: 0,
            transform: 'scale(.8)',
        }, exitOptions).then(remove, remove);
    }, [isPresent]);

    return <div
        ref={scope}
        style={{marginTop: GAP}}
        data-exiting={isPresent ? undefined: ''}
    >
        {children}
    </div>;
};


export default MotionDrawer;
