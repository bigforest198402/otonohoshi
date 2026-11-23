export function mediaFailure(error){
 const name=error.name||'Error';
 const advice=name==='NotAllowedError'?'Chromeが再生を許可しませんでした。ヤマハの小窓で使う音源を一度再生し、一時停止してから、もう一度はじめてください。':name==='AbortError'?'音源の再生が停止操作や読み込みで中断されました。小窓で再生・一時停止を確かめてから、もう一度はじめてください。':name==='NotSupportedError'?'音源を再生できません。ヤマハの小窓だけで再生できるか確認してください。':/Timeout/.test(name)?'音源の読み込み・再生開始が間に合いませんでした。小窓で読み込みを待ち、一度再生してから一時停止してください。':'音源の操作に失敗しました。ヤマハの小窓を確認してください。';
 return `${advice}［${name}：${error.message||'詳細なし'}］`;
}
