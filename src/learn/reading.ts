export interface Reading { title: string; site: string; url: string }

/** Outside pages, each opened and checked on 2026-12-30: free to read, and about what the lesson says */
export const READ = {
  gpuTour: { title: 'Inside the GPU: how modern graphics chips work', site: 'LearnOpenCV', url: 'https://learnopencv.com/modern-gpu-architecture-explained/' },
  hopper: { title: 'NVIDIA Hopper architecture in depth', site: 'NVIDIA', url: 'https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/' },
  lecture: { title: 'Lecture: threads, warps and tensor cores', site: 'Cornell CS 4787', url: 'https://www.cs.cornell.edu/courses/cs4787/2026fa/lectures/lecture19.html' },
  brrr: { title: 'Making deep learning go brrrr: math or memory?', site: 'Horace He', url: 'https://horace.io/brrr_intro.html' },
  hbm: { title: 'High-bandwidth memory', site: 'Semiconductor Engineering', url: 'https://semiengineering.com/knowledge_centers/memory/volatile-memory/dynamic-random-access-memory/high-bandwidth-memory/' },
  nvlink: { title: 'What is NVLink?', site: 'NVIDIA', url: 'https://blogs.nvidia.com/blog/what-is-nvidia-nvlink/' },
  dgx: { title: 'DGX H100 user guide', site: 'NVIDIA', url: 'https://docs.nvidia.com/dgx/dgxh100-user-guide/introduction-to-dgxh100.html' },
  liquid: { title: 'Direct-to-chip liquid cooling, step by step', site: 'Vertiv', url: 'https://www.vertiv.com/en-us/about/news-and-insights/articles/educational-articles/understanding-direct-to-chip-cooling-in-hpc-infrastructure-a-deep-dive-into-liquid-cooling' },
  cooling: { title: 'Air, evaporative, liquid and hybrid cooling compared', site: 'Data Center Frontier', url: 'https://www.datacenterfrontier.com/cooling/article/55389787/tech-explainer-data-center-cooling-air-evaporative-liquid-and-hybrid-approaches' },
  crac: { title: 'CRAC and CRAH units: the difference', site: 'DataSpan', url: 'https://dataspan.com/blog/crac-vs-crah-cooling-units-whats-the-difference/' },
  power: { title: 'Data center power, from the utility to the rack', site: 'phoenixNAP', url: 'https://phoenixnap.com/blog/data-center-power' },
  racks: { title: 'Server rack sizes explained', site: 'phoenixNAP', url: 'https://phoenixnap.com/blog/server-rack-sizes' },
  servers: { title: 'What are servers? A practical guide', site: 'Splunk', url: 'https://www.splunk.com/en_us/blog/learn/computer-servers' },
  fabric: { title: 'What is a data center fabric?', site: 'HPE', url: 'https://www.hpe.com/ca/en/what-is/data-center-fabric.html' },
  rails: { title: 'Rail-optimized networks for GPUs', site: 'Juniper', url: 'https://www.juniper.net/documentation/us/en/software/jvd/jvd-ai-dc-apstra-nvidia-weka/rail_optimized_fabric.html' },
  llm: { title: 'How a language model answers, and what slows it down', site: 'NVIDIA', url: 'https://developer.nvidia.com/blog/mastering-llm-techniques-inference-optimization' },
  transformer: { title: 'Transformer Explainer: a small model running in your browser', site: 'Georgia Tech', url: 'https://poloclub.github.io/transformer-explainer/' },
  nccl: { title: 'How GPUs share results: NCCL overview', site: 'NVIDIA', url: 'https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/overview.html' },
  switches: { title: 'What is a network switch? Switch vs. router', site: 'Cloudflare', url: 'https://www.cloudflare.com/learning/network-layer/what-is-a-network-switch' },
  teardown: { title: 'Inside a 32-port 400G switch, with photos', site: 'ServeTheHome', url: 'https://www.servethehome.com/inside-an-innovium-teralynx-7-based-32x-400gbe-switch/2' },
  routers: { title: 'Lecture slides: what is inside a router', site: 'Princeton COS 461', url: 'https://www.cs.princeton.edu/courses/archive/spr20/cos461/docs/lec04-routers.pdf' },
  hardware: { title: 'Router and switch hardware: what really differs', site: 'ipSpace.net', url: 'https://blog.ipspace.net/2022/01/more-router-switch-hardware/' },
  webpage: { title: 'What happens when you type a URL?', site: 'DEV Community', url: 'https://dev.to/devshefali/what-happens-when-you-type-a-url-web-architecture-explained-simply-1lpg' },
} satisfies Record<string, Reading>
