p(){ k=$1; f=$2; T="silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse"
 case $f in
 dry) A="$T,highpass=f=90,acompressor=threshold=-20dB:ratio=3";;
 phone) A="$T,highpass=f=300,lowpass=f=3800,acompressor=threshold=-26dB:ratio=6:makeup=3,volume=1.2";;
 app) A="$T,highpass=f=240,lowpass=f=7000,acompressor=threshold=-22dB:ratio=5:makeup=2,aecho=0.8:0.5:24:0.18";;
 big) A="$T,asetrate=44100*0.86,aresample=44100,bass=g=5:f=130,acompressor=threshold=-20dB:ratio=4:makeup=2,aecho=0.8:0.5:40:0.2";;
 radio) A="$T,highpass=f=420,lowpass=f=3100,acompressor=threshold=-26dB:ratio=8:makeup=4,acrusher=bits=9:mix=0.35:samples=2,volume=1.3";;
 pa) A="$T,highpass=f=350,lowpass=f=4200,vibrato=f=1.1:d=0.12,aecho=0.8:0.75:90|210:0.35|0.22,acrusher=bits=10:mix=0.3";;
 tape) A="$T,highpass=f=220,lowpass=f=3600,vibrato=f=0.9:d=0.14,acrusher=bits=10:mix=0.25";;
 near) A="$T,highpass=f=140,lowpass=f=6500,vibrato=f=2.2:d=0.08,aecho=0.8:0.6:38:0.25";;
 ghost) A="$T,highpass=f=250,lowpass=f=4500,aecho=0.8:0.7:180|390:0.45|0.3";;
 beast) A="$T,asetrate=44100*0.74,aresample=44100,asplit=2[a][b];[b]asetrate=44100*0.72,aresample=44100,volume=0.7[c];[a][c]amix=inputs=2:duration=longest:normalize=0,highpass=f=45,acompressor=threshold=-20dB:ratio=4:makeup=2,aecho=0.8:0.6:45:0.3";;
 esac
 ffmpeg -v error -y -i raw/$k.mp3 -filter_complex "[0:a]aresample=44100,aformat=channel_layouts=mono,$A,loudnorm=I=-17:TP=-1.5[o]" -map "[o]" -ar 44100 -ac 1 -b:a 72k www/v/$k.mp3 || echo bad $k; }
export -f p; python3 -c "
from lines import L
for k,(v,f,t) in L.items(): print(k,f)" | xargs -P4 -L1 bash -c 'p $0 $1'
